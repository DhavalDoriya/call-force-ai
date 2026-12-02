<?php

namespace App\Console\Commands;

use App\Mail\MonthlyFinanceSummary;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

#[Signature('finance:email-monthly')]
#[Description('Queues the prior calendar month finance summary for active finance staff.')]
class EmailMonthlyFinanceSummary extends Command
{
    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $timezone = (string) config('app.timezone');
        $periodStart = CarbonImmutable::now($timezone)->subMonth()->startOfMonth();
        $fromUtc = $periodStart->utc()->toDateTimeString();
        $toUtcExclusive = $periodStart->addMonth()->utc()->toDateTimeString();
        $rows = DB::table('call_ledger_entries')
            ->where('created_at', '>=', $fromUtc)
            ->where('created_at', '<', $toUtcExclusive)
            ->select('currency')
            ->selectRaw('COUNT(*) as call_count')
            ->selectRaw('COALESCE(SUM(revenue_minor), 0) as revenue_minor')
            ->selectRaw('COALESCE(SUM(cost_minor), 0) as cost_minor')
            ->groupBy('currency')
            ->orderBy('currency')
            ->get()
            ->map(static fn (object $row): array => [
                'currency' => $row->currency,
                'call_count' => (int) $row->call_count,
                'revenue_minor' => (int) $row->revenue_minor,
                'cost_minor' => (int) $row->cost_minor,
                'profit_minor' => (int) $row->revenue_minor - (int) $row->cost_minor,
            ])->all();

        if ($rows === []) {
            $rows[] = ['currency' => 'INR', 'call_count' => 0, 'revenue_minor' => 0, 'cost_minor' => 0, 'profit_minor' => 0];
        }

        $recipients = User::query()->where('account_type', 'staff')
            ->where('role', 'finance')->where('status', 'active')->get();
        foreach ($recipients as $recipient) {
            Mail::to($recipient)->queue(new MonthlyFinanceSummary($periodStart->format('F Y'), $rows));
        }

        $this->info(sprintf('Queued %d monthly finance summaries for %s.', $recipients->count(), $periodStart->format('F Y')));

        return self::SUCCESS;
    }
}
