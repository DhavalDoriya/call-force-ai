<?php

namespace App\Services;

use Closure;

final class FakeDialer
{
    /**
     * @param  array<int, DialerOutcome>  $fixedOutcomes
     */
    public function __construct(
        private array $fixedOutcomes = [],
        private int $delayMilliseconds = 0,
        private ?Closure $beforeOutcome = null,
    ) {}

    public function dial(): DialerOutcome
    {
        if ($this->delayMilliseconds > 0) {
            usleep($this->delayMilliseconds * 1000);
        }

        if ($this->beforeOutcome !== null) {
            ($this->beforeOutcome)();
        }

        if ($this->fixedOutcomes !== []) {
            return array_shift($this->fixedOutcomes);
        }

        $result = random_int(1, 100);

        if ($result <= 60) {
            return new DialerOutcome('ended', random_int(5, (int) config('campaigns.fake_duration_seconds', 600)));
        }

        if ($result <= 70) {
            return new DialerOutcome('declined', 0);
        }

        if ($result <= 90) {
            return new DialerOutcome('unanswered', 0);
        }

        return new DialerOutcome('failed', 0);
    }
}
