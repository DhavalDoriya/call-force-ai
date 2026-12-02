<?php

namespace App\Jobs;

use App\Services\CampaignExecutionService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Throwable;

class ProcessCampaignContact implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public array $backoff = [2, 5, 10];

    public int $timeout = 60;

    public function __construct(public string $contactId, public int $expectedAttempt) {}

    public function handle(CampaignExecutionService $execution): void
    {
        $execution->process($this->contactId, $this->expectedAttempt);
    }

    public function failed(?Throwable $exception): void
    {
        app(CampaignExecutionService::class)->fail($this->contactId, $this->expectedAttempt, $exception);
    }
}
