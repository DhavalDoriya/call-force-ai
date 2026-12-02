<?php

namespace App\Console\Commands;

use App\Services\CampaignExecutionService;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('campaigns:recover-expired-call-slots')]
#[Description('Reconcile expired campaign call leases and release stale call slots.')]
class RecoverExpiredCampaignCallSlots extends Command
{
    public function handle(CampaignExecutionService $execution): int
    {
        $recovered = $execution->recoverExpiredCallSlots();
        $this->info("Recovered {$recovered} expired campaign call slot(s).");

        return self::SUCCESS;
    }
}
