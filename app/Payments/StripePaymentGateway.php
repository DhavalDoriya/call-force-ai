<?php

namespace App\Payments;

use App\Contracts\PaymentGateway;
use App\Models\Payment;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory as HttpFactory;
use Illuminate\Http\Client\RequestException;
use RuntimeException;

class StripePaymentGateway implements PaymentGateway
{
    public function __construct(private readonly HttpFactory $http) {}

    public function webhookSignatureHeader(): string
    {
        return 'Stripe-Signature';
    }

    public function createCheckoutSession(
        Payment $payment,
        string $successUrl,
        string $cancelUrl,
        array $credentials = [],
    ): CheckoutSession {
        $secretKey = $credentials['secret_key'] ?? config('services.stripe.secret');

        if (! is_string($secretKey) || $secretKey === '') {
            throw new RuntimeException('Stripe is not configured.');
        }

        $response = $this->http
            ->baseUrl('https://api.stripe.com/v1')
            ->withToken($secretKey)
            ->asForm()
            ->connectTimeout(5)
            ->timeout(15)
            ->withHeaders(['Idempotency-Key' => 'checkout-'.$payment->id])
            ->post('/checkout/sessions', [
                'mode' => 'payment',
                'success_url' => $successUrl,
                'cancel_url' => $cancelUrl,
                'client_reference_id' => (string) $payment->getKey(),
                'metadata[payment_id]' => (string) $payment->getKey(),
                'metadata[organization_id]' => (string) $payment->organization_id,
                'metadata[package_id]' => (string) $payment->package_id,
                'line_items[0][quantity]' => 1,
                'line_items[0][price_data][currency]' => strtolower((string) $payment->currency),
                'line_items[0][price_data][unit_amount]' => (int) $payment->amount_minor,
                'line_items[0][price_data][product_data][name]' => (string) $payment->package_name,
            ])
            ->throw()
            ->json();

        if (! is_array($response) || ! is_string($response['id'] ?? null) || ! is_string($response['url'] ?? null)) {
            throw new RuntimeException('Stripe returned an invalid checkout session.');
        }

        return new CheckoutSession($response['id'], $response['url']);
    }

    /**
     * @param  array{secret_key?: string, webhook_secret?: string}  $credentials
     * @return array{id: string, status: string, payment_status: string, amount_total: int, currency: string, payment_intent: ?string, metadata: array<string, string>}
     */
    public function retrieveCheckoutSession(string $sessionId, array $credentials = []): array
    {
        $secretKey = $credentials['secret_key'] ?? config('services.stripe.secret');

        if (! is_string($secretKey) || $secretKey === '') {
            throw new RuntimeException('Stripe is not configured for payment status checks.');
        }

        try {
            $response = $this->http
                ->baseUrl('https://api.stripe.com/v1')
                ->withToken($secretKey)
                ->connectTimeout(5)
                ->timeout(10)
                ->get('/checkout/sessions/'.rawurlencode($sessionId))
                ->throw()
                ->json();
        } catch (ConnectionException|RequestException) {
            throw new RuntimeException('Could not fetch the checkout status from Stripe. Try again later.');
        }

        if (! is_array($response)
            || ! is_string($response['id'] ?? null)
            || ! is_string($response['status'] ?? null)
            || ! is_string($response['payment_status'] ?? null)
            || ! is_numeric($response['amount_total'] ?? null)
            || ! is_string($response['currency'] ?? null)
            || ! is_array($response['metadata'] ?? null)) {
            throw new RuntimeException('Stripe returned an invalid checkout session.');
        }

        $metadata = array_filter(
            $response['metadata'],
            fn (mixed $value): bool => is_string($value),
        );
        $paymentIntent = $response['payment_intent'] ?? null;

        return [
            'id' => $response['id'],
            'status' => $response['status'],
            'payment_status' => $response['payment_status'],
            'amount_total' => (int) $response['amount_total'],
            'currency' => strtoupper($response['currency']),
            'payment_intent' => is_string($paymentIntent) ? $paymentIntent : null,
            'metadata' => $metadata,
        ];
    }

    public function verifyWebhook(string $payload, string $signature, array $credentials = []): VerifiedPaymentEvent
    {
        $webhookSecret = $credentials['webhook_secret'] ?? config('services.stripe.webhook_secret');

        if (! is_string($webhookSecret) || $webhookSecret === '') {
            throw new RuntimeException('Stripe webhook verification is not configured.');
        }

        $parts = [];
        foreach (explode(',', $signature) as $part) {
            [$key, $value] = array_pad(explode('=', trim($part), 2), 2, null);
            if (is_string($key) && is_string($value)) {
                $parts[$key][] = $value;
            }
        }

        $timestamp = $parts['t'][0] ?? null;
        if (! is_string($timestamp) || ! ctype_digit($timestamp) || abs(now()->timestamp - (int) $timestamp) > 300) {
            throw new RuntimeException('Stripe webhook signature timestamp is invalid or expired.');
        }

        $expectedSignature = hash_hmac('sha256', $timestamp.'.'.$payload, $webhookSecret);
        $isValid = collect($parts['v1'] ?? [])->contains(
            fn (string $candidate): bool => hash_equals($expectedSignature, $candidate),
        );

        if (! $isValid) {
            throw new RuntimeException('Stripe webhook signature is invalid.');
        }

        $event = json_decode($payload, true);
        $object = is_array($event) ? ($event['data']['object'] ?? null) : null;
        $metadata = is_array($object) ? ($object['metadata'] ?? []) : [];

        if (! is_array($event) || ! is_array($object) || ! is_array($metadata)) {
            throw new RuntimeException('Stripe webhook payload is invalid.');
        }

        $eventId = $event['id'] ?? null;
        $eventType = $event['type'] ?? null;
        $paymentId = $metadata['payment_id'] ?? null;
        $sessionId = $object['id'] ?? null;
        $amount = $object['amount_total'] ?? null;
        $currency = $object['currency'] ?? null;

        if (! is_string($eventId) || ! is_string($eventType)) {
            throw new RuntimeException('Stripe webhook is missing event details.');
        }

        return new VerifiedPaymentEvent(
            eventId: $eventId,
            eventType: $eventType,
            paymentId: is_string($paymentId) ? $paymentId : null,
            checkoutSessionId: is_string($sessionId) ? $sessionId : null,
            amountMinor: is_numeric($amount) ? (int) $amount : null,
            currency: is_string($currency) ? strtoupper($currency) : null,
            organizationId: is_string($metadata['organization_id'] ?? null) ? $metadata['organization_id'] : null,
            packageId: is_string($metadata['package_id'] ?? null) ? $metadata['package_id'] : null,
            providerPaymentId: is_string($object['payment_intent'] ?? null) ? $object['payment_intent'] : null,
            paid: $eventType === 'checkout.session.completed' && ($object['payment_status'] ?? null) === 'paid',
        );
    }
}
