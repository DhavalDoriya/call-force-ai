<?php

namespace App\Contracts;

use App\Models\Payment;
use App\Payments\CheckoutSession;
use App\Payments\VerifiedPaymentEvent;

interface PaymentGateway
{
    public function webhookSignatureHeader(): string;

    /**
     * @param  array{secret_key?: string, webhook_secret?: string}  $credentials
     */
    public function createCheckoutSession(
        Payment $payment,
        string $successUrl,
        string $cancelUrl,
        array $credentials = [],
    ): CheckoutSession;

    /**
     * @param  array{secret_key?: string, webhook_secret?: string}  $credentials
     * @return array{id: string, status: string, payment_status: string, amount_total: int, currency: string, payment_intent: ?string, metadata: array<string, string>}
     */
    public function retrieveCheckoutSession(string $sessionId, array $credentials = []): array;

    /**
     * @param  array{secret_key?: string, webhook_secret?: string}  $credentials
     */
    public function verifyWebhook(string $payload, string $signature, array $credentials = []): VerifiedPaymentEvent;
}
