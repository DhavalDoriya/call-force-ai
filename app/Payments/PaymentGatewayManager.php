<?php

namespace App\Payments;

use App\Contracts\PaymentGateway;
use Illuminate\Contracts\Container\Container;
use InvalidArgumentException;

class PaymentGatewayManager
{
    public function __construct(private readonly Container $container) {}

    public function driver(?string $name = null): PaymentGateway
    {
        $name ??= (string) config('services.payments.default', 'stripe');
        $drivers = config('services.payments.drivers', []);
        $class = is_array($drivers) ? ($drivers[$name] ?? null) : null;

        if (! is_string($class) || ! is_subclass_of($class, PaymentGateway::class)) {
            throw new InvalidArgumentException("Payment provider [{$name}] is not configured.");
        }

        return $this->container->make($class);
    }
}
