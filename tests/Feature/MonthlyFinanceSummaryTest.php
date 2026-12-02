<?php

namespace Tests\Feature;

use App\Mail\MonthlyFinanceSummary;
use App\Models\Agent;
use App\Models\Call;
use App\Models\CallLedgerEntry;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class MonthlyFinanceSummaryTest extends TestCase
{
    use RefreshDatabase;

    public function test_monthly_finance_command_queues_summary_for_active_finance_users(): void
    {
        Mail::fake();
        $finance = User::factory()->create(['account_type' => 'staff', 'role' => 'finance', 'status' => 'active']);
        User::factory()->create(['account_type' => 'staff', 'role' => 'finance', 'status' => 'inactive']);
        User::factory()->create(['account_type' => 'staff', 'role' => 'support', 'status' => 'active']);

        $organization = Organization::factory()->create();
        $agent = Agent::factory()->create(['organization_id' => $organization->id]);
        $periodStart = now()->subMonth()->startOfMonth()->addDays(3);
        $call = Call::query()->create([
            'organization_id' => $organization->id,
            'agent_id' => $agent->id,
            'direction' => 'outbound',
            'status' => 'ended',
            'started_at' => $periodStart,
            'ended_at' => $periodStart,
            'created_at' => $periodStart,
            'updated_at' => $periodStart,
        ]);
        $entry = CallLedgerEntry::query()->create([
            'call_id' => $call->id,
            'organization_id' => $organization->id,
            'agent_id' => $agent->id,
            'currency' => 'INR',
            'revenue_minor' => 1000,
            'cost_minor' => 250,
            'profit_minor' => 750,
        ]);
        DB::table('call_ledger_entries')->where('id', $entry->id)->update([
            'created_at' => $periodStart,
            'updated_at' => $periodStart,
        ]);

        Artisan::call('finance:email-monthly');
        $this->assertSame(1, User::query()->where('account_type', 'staff')->where('role', 'finance')->where('status', 'active')->count());
        Mail::assertQueuedCount(1);

        Mail::assertQueued(MonthlyFinanceSummary::class);
        $mail = Mail::queued(MonthlyFinanceSummary::class)->first();
        $this->assertSame($finance->email, $mail->to[0]['address']);
        $this->assertSame(1, $mail->totals[0]['call_count']);
        $this->assertSame(750, $mail->totals[0]['profit_minor']);
    }
}
