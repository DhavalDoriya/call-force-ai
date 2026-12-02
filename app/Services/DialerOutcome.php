<?php

namespace App\Services;

final readonly class DialerOutcome
{
    public function __construct(
        public string $status,
        public int $durationSeconds,
    ) {}
}
