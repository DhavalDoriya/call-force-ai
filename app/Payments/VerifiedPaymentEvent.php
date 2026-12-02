<?php

namespace App\Payments;

final readonly class VerifiedPaymentEvent
{
    public function __construct(
        public string $eventId,
        public string $eventType,
        public ?string $paymentId,
        public ?string $checkoutSessionId,
        public ?int $amountMinor,
        public ?string $currency,
        public ?string $organizationId,
        public ?string $packageId,
        public ?string $providerPaymentId,
        public bool $paid,
    ) {}
}
