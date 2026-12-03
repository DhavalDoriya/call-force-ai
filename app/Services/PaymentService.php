<?php

namespace App\Services;

use App\Models\Organization;
use App\Models\Package;
use App\Models\Payment;
use App\Models\PaymentGatewaySetting;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use App\Models\WebhookEvent;
use App\Payments\PaymentGatewayManager;
use App\Payments\VerifiedPaymentEvent;
use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class PaymentService
{
    public function __construct(private readonly PaymentGatewayManager $gateways) {}

    public function signatureHeader(string $provider): string
    {
        return $this->gateways->driver($provider)->webhookSignatureHeader();
    }

    /**
     * @return array{payment: Payment, checkout_url: string}
     */
    public function startCheckout(Organization $organization, Package $package, string $idempotencyKey, string $customerEmail): array
    {
        $existingPayment = Payment::query()->where('idempotency_key', $idempotencyKey)->first();

        if ($existingPayment !== null) {
            if ($existingPayment->organization_id !== $organization->id) {
                throw new RuntimeException('The idempotency key is already in use.');
            }

            $checkoutUrl = $existingPayment->metadata['checkout_url'] ?? null;
            if (is_string($checkoutUrl)) {
                return ['payment' => $existingPayment, 'checkout_url' => $checkoutUrl];
            }

            throw new RuntimeException('The previous checkout request is still being processed.');
        }

        $setting = PaymentGatewaySetting::query()->where('is_active', true)->first();
        $provider = $setting?->provider ?? (string) config('services.payments.default', 'stripe');
        $payment = Payment::query()->create([
            'organization_id' => $organization->id,
            'package_id' => $package->id,
            'provider' => $provider,
            'idempotency_key' => $idempotencyKey,
            'status' => 'pending',
            'package_name' => $package->name,
            'amount_minor' => $package->price_minor,
            'currency' => $package->currency,
            'credits' => $package->credits,
        ]);

        try {
            $session = $this->gateways->driver($provider)->createCheckoutSession(
                $payment,
                route('checkout.success', $payment),
                route('checkout.cancel', $payment),
                $customerEmail,
                $this->credentials($setting, requireApiSecret: true),
            );
        } catch (\Throwable $exception) {
            $payment->update(['status' => 'failed']);
            throw $exception;
        }

        $payment->update([
            'provider_session_id' => $session->id,
            'metadata' => ['checkout_url' => $session->url],
        ]);

        return ['payment' => $payment->refresh(), 'checkout_url' => $session->url];
    }

    /**
     * @return array{status: string, payment_id: ?string}
     */
    public function processWebhook(string $provider, string $payload, string $signature): array
    {
        $setting = PaymentGatewaySetting::query()->where('provider', $provider)->where('is_active', true)->first();
        try {
            $webhookSecret = $setting?->webhook_secret;
        } catch (DecryptException) {
            throw new RuntimeException('The saved webhook secret cannot be decrypted. Save it again in Payment Gateway settings.');
        }

        if (! is_string($webhookSecret) || $webhookSecret === '') {
            throw new RuntimeException('An active payment gateway with a webhook secret is required.');
        }

        $event = $this->gateways->driver($provider)->verifyWebhook($payload, $signature, ['webhook_secret' => $webhookSecret]);

        try {
            $webhookEvent = WebhookEvent::query()->create([
                'provider' => $provider,
                'event_id' => $event->eventId,
                'event_type' => $event->eventType,
                'status' => 'received',
                'attempts' => 1,
            ]);
        } catch (QueryException) {
            $webhookEvent = WebhookEvent::query()->where('provider', $provider)->where('event_id', $event->eventId)->first();

            if ($webhookEvent === null) {
                throw new RuntimeException('Unable to claim the payment event.');
            }

            if (in_array($webhookEvent->status, ['processed', 'ignored', 'quarantined'], true)) {
                return ['status' => 'duplicate', 'payment_id' => $webhookEvent->payment_id];
            }

            $webhookEvent->update(['attempts' => $webhookEvent->attempts + 1]);
        }

        if (! $event->paid || $event->paymentId === null || $event->checkoutSessionId === null
            || $event->amountMinor === null || $event->currency === null || $event->organizationId === null) {
            $webhookEvent->update(['status' => 'ignored', 'processed_at' => now()]);

            return ['status' => 'ignored', 'payment_id' => null];
        }

        return $this->creditVerifiedPayment($provider, $event, $webhookEvent);
    }

    public function refreshPendingPayment(Payment $payment): Payment
    {
        if ($payment->status !== 'pending') {
            return $payment->refresh();
        }

        if (! is_string($payment->provider_session_id) || $payment->provider_session_id === '') {
            throw new RuntimeException('This pending payment has no checkout session to refresh.');
        }

        $setting = PaymentGatewaySetting::query()->where('provider', $payment->provider)->first();
        $session = $this->gateways->driver($payment->provider)->retrieveCheckoutSession(
            $payment->provider_session_id,
            $this->credentials($setting, requireApiSecret: true),
        );
        $metadata = $session['metadata'];

        if ($session['id'] !== $payment->provider_session_id
            || $session['amount_total'] !== $payment->amount_minor
            || $session['currency'] !== strtoupper($payment->currency)
            || ($metadata['payment_id'] ?? null) !== $payment->id
            || ($metadata['organization_id'] ?? null) !== $payment->organization_id
            || ($payment->package_id !== null && ($metadata['package_id'] ?? null) !== $payment->package_id)) {
            throw new RuntimeException('Stripe checkout details do not match this payment.');
        }

        if ($session['status'] === 'complete' && $session['payment_status'] === 'paid') {
            $event = new VerifiedPaymentEvent(
                eventId: 'manual_sync_'.$payment->id,
                eventType: 'checkout.session.completed',
                paymentId: $payment->id,
                checkoutSessionId: $session['id'],
                amountMinor: $session['amount_total'],
                currency: $session['currency'],
                organizationId: $payment->organization_id,
                packageId: $payment->package_id,
                providerPaymentId: $session['payment_intent'],
                paid: true,
            );
            $webhookEvent = WebhookEvent::query()->firstOrCreate(
                ['provider' => $payment->provider, 'event_id' => $event->eventId],
                ['event_type' => 'manual.checkout_session.sync', 'status' => 'received', 'attempts' => 1],
            );

            if (in_array($webhookEvent->status, ['processed', 'ignored', 'quarantined'], true)) {
                return $payment->refresh();
            }

            if (! $webhookEvent->wasRecentlyCreated) {
                $webhookEvent->update(['attempts' => $webhookEvent->attempts + 1]);
            }

            $this->creditVerifiedPayment($payment->provider, $event, $webhookEvent);

            return $payment->refresh();
        }

        if ($session['status'] === 'expired') {
            DB::transaction(function () use ($payment): void {
                $lockedPayment = Payment::query()->whereKey($payment->id)->lockForUpdate()->first();

                if ($lockedPayment?->status === 'pending') {
                    $lockedPayment->update(['status' => 'failed']);
                }
            });
        }

        return $payment->refresh();
    }

    /**
     * @return array{status: string, payment_id: ?string}
     */
    private function creditVerifiedPayment(string $provider, VerifiedPaymentEvent $event, WebhookEvent $webhookEvent): array
    {
        return DB::transaction(function () use ($event, $webhookEvent, $provider): array {
            $payment = Payment::query()->whereKey($event->paymentId)->lockForUpdate()->first();

            if ($payment === null || $payment->provider !== $provider
                || $payment->provider_session_id !== $event->checkoutSessionId
                || $payment->amount_minor !== $event->amountMinor
                || strtoupper($payment->currency) !== $event->currency
                || $payment->organization_id !== $event->organizationId
                || ($event->packageId !== null && $payment->package_id !== $event->packageId)) {
                $webhookEvent->update(['status' => 'quarantined', 'processed_at' => now()]);

                return ['status' => 'quarantined', 'payment_id' => $payment?->id];
            }

            if ($payment->status === 'paid') {
                $webhookEvent->update(['status' => 'processed', 'payment_id' => $payment->id, 'processed_at' => now()]);

                return ['status' => 'already_credited', 'payment_id' => $payment->id];
            }

            $wallet = Wallet::query()->firstOrCreate(['organization_id' => $payment->organization_id]);
            $wallet = Wallet::query()->whereKey($wallet->id)->lockForUpdate()->firstOrFail();
            $balanceBefore = (int) $wallet->balance_credits;
            $balanceAfter = $balanceBefore + $payment->credits;

            WalletTransaction::query()->create([
                'wallet_id' => $wallet->id,
                'organization_id' => $payment->organization_id,
                'payment_id' => $payment->id,
                'type' => 'credit',
                'credits_delta' => $payment->credits,
                'balance_before' => $balanceBefore,
                'balance_after' => $balanceAfter,
                'idempotency_key' => 'payment:'.$payment->id,
            ]);
            $wallet->update([
                'balance_credits' => $balanceAfter,
                'credits_purchased' => $wallet->credits_purchased + $payment->credits,
            ]);
            $payment->update(['status' => 'paid', 'provider_payment_id' => $event->providerPaymentId ?? $event->checkoutSessionId, 'paid_at' => now()]);
            $webhookEvent->update(['status' => 'processed', 'payment_id' => $payment->id, 'processed_at' => now()]);

            return ['status' => 'credited', 'payment_id' => $payment->id];
        });
    }

    /**
     * @return array{secret_key?: string}
     */
    private function credentials(?PaymentGatewaySetting $setting, bool $requireApiSecret = false): array
    {
        $credentials = [];

        try {
            $secretKey = $setting?->secret_key;
        } catch (DecryptException) {
            $secretKey = null;
        }

        if (is_string($secretKey) && $secretKey !== '') {
            $credentials['secret_key'] = $secretKey;
        } elseif (filled(config('services.stripe.secret'))) {
            $credentials['secret_key'] = (string) config('services.stripe.secret');
        } elseif ($requireApiSecret && is_string($setting?->getRawOriginal('secret_key')) && $setting->getRawOriginal('secret_key') !== '') {
            throw new RuntimeException('The saved Stripe secret key cannot be decrypted. Re-enter the Stripe secret key in Payment Gateway settings or restore the APP_KEY used to save it.');
        }

        return $credentials;
    }
}
