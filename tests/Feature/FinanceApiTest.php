<?php

namespace Tests\Feature;

use App\Models\Agent;
use App\Models\Call;
use App\Models\CallLedgerEntry;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class FinanceApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_finance_totals_filter_profit_and_loss_and_handle_zero_revenue(): void
    {
        $finance = User::factory()->create(['role' => 'finance']);
        $organization = Organization::factory()->create();
        $agent = Agent::factory()->create(['organization_id' => $organization->id]);
        $this->createLedgerEntry($organization, $agent, 1000, 250);
        $this->createLedgerEntry($organization, $agent, 0, 100);

        $this->actingAs($finance)->getJson('/api/v1/admin/finance/calls?result=profit')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('summary.revenue_minor', 1000)
            ->assertJsonPath('summary.profit_minor', 750);

        $this->actingAs($finance)->getJson('/api/v1/admin/finance/organizations')
            ->assertOk()
            ->assertJsonPath('data.0.margin_percent', 65)
            ->assertJsonPath('data.0.profit_minor', 650);
    }

    public function test_zero_revenue_margin_is_null_and_dashboard_hides_finance_from_support(): void
    {
        $support = User::factory()->create(['role' => 'support']);
        $organization = Organization::factory()->create();
        $agent = Agent::factory()->create(['organization_id' => $organization->id]);
        $this->createLedgerEntry($organization, $agent, 0, 100);

        $this->actingAs(User::factory()->create(['role' => 'finance']))
            ->getJson('/api/v1/admin/finance/organizations')
            ->assertOk()
            ->assertJsonPath('data.0.margin_percent', null);

        $this->actingAs($support)->getJson('/api/v1/admin/dashboard/summary')
            ->assertOk()
            ->assertJsonMissingPath('data.finance_this_month');
    }

    public function test_dashboard_distinguishes_inactive_from_suspended_organizations(): void
    {
        Organization::factory()->create(['status' => 'inactive']);
        Organization::factory()->create(['status' => 'suspended']);

        $this->actingAs(User::factory()->create(['role' => 'support']))
            ->getJson('/api/v1/admin/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('data.organizations.inactive', 1)
            ->assertJsonPath('data.organizations.suspended', 1);
    }

    public function test_dashboard_period_returns_equal_prior_period_totals_and_daily_series(): void
    {
        Carbon::setTestNow(Carbon::parse('2026-12-03 12:00:00', 'UTC'));

        try {
            $finance = User::factory()->create(['role' => 'finance']);
            $organization = Organization::factory()->create();
            $agent = Agent::factory()->create(['organization_id' => $organization->id]);
            $this->createLedgerEntry($organization, $agent, 1000, 250, '2026-12-03 10:00:00');
            $this->createLedgerEntry($organization, $agent, 500, 100, '2026-11-04 10:00:00');
            $this->createLedgerEntry($organization, $agent, 300, 150, '2026-11-03 10:00:00');
            $this->createLedgerEntry($organization, $agent, 200, 50, '2026-10-04 10:00:00');

            $this->actingAs($finance)->getJson('/api/v1/admin/dashboard/summary?period=30d')
                ->assertOk()
                ->assertJsonPath('data.period.from', '2026-11-04')
                ->assertJsonPath('data.period.to', '2026-12-03')
                ->assertJsonPath('data.period.previous_from', '2026-10-05')
                ->assertJsonPath('data.period.previous_to', '2026-11-03')
                ->assertJsonPath('data.calls_this_period', 2)
                ->assertJsonPath('data.calls_previous_period', 1)
                ->assertJsonPath('data.finance_this_period.revenue_minor', 1500)
                ->assertJsonPath('data.finance_this_period.cost_minor', 350)
                ->assertJsonPath('data.finance_previous_period.revenue_minor', 300)
                ->assertJsonPath('data.finance_previous_period.cost_minor', 150);

            $this->actingAs($finance)->getJson('/api/v1/admin/dashboard/finance-series?period=30d')
                ->assertOk()
                ->assertJsonPath('meta.period', '30d')
                ->assertJsonPath('meta.granularity', 'day')
                ->assertJsonCount(30, 'data')
                ->assertJsonPath('data.0.bucket', '2026-11-04')
                ->assertJsonPath('data.29.bucket', '2026-12-03')
                ->assertJsonPath('data.29.revenue_minor', 1000);
        } finally {
            Carbon::setTestNow();
        }
    }

    public function test_dashboard_finance_series_uses_weekly_and_monthly_buckets_for_longer_presets(): void
    {
        $finance = User::factory()->create(['role' => 'finance']);

        $this->actingAs($finance)->getJson('/api/v1/admin/dashboard/finance-series?period=90d')
            ->assertOk()
            ->assertJsonPath('meta.granularity', 'week')
            ->assertJsonCount(13, 'data');

        $this->actingAs($finance)->getJson('/api/v1/admin/dashboard/finance-series?period=6m')
            ->assertOk()
            ->assertJsonPath('meta.granularity', 'month')
            ->assertJsonCount(6, 'data');

        $this->actingAs($finance)->getJson('/api/v1/admin/dashboard/finance-series?period=12m')
            ->assertOk()
            ->assertJsonPath('meta.granularity', 'month')
            ->assertJsonCount(12, 'data');
    }

    public function test_dashboard_period_is_validated_and_finance_remains_hidden_from_support(): void
    {
        $support = User::factory()->create(['role' => 'support']);

        $this->actingAs($support)->getJson('/api/v1/admin/dashboard/summary?period=all')
            ->assertUnprocessable();

        $this->actingAs($support)->getJson('/api/v1/admin/dashboard/summary?period=30d')
            ->assertOk()
            ->assertJsonMissingPath('data.finance_this_month')
            ->assertJsonMissingPath('data.finance_this_period')
            ->assertJsonMissingPath('data.finance_previous_period');
    }

    private function createLedgerEntry(Organization $organization, Agent $agent, int $revenue, int $cost, ?string $occurredAt = null): void
    {
        $occurredAt ??= now()->toDateTimeString();
        $call = Call::query()->create([
            'organization_id' => $organization->id,
            'agent_id' => $agent->id,
            'status' => 'ended',
            'direction' => 'outbound',
            'started_at' => $occurredAt,
            'ended_at' => $occurredAt,
        ]);

        $ledgerEntry = CallLedgerEntry::query()->create([
            'call_id' => $call->id,
            'organization_id' => $organization->id,
            'agent_id' => $agent->id,
            'currency' => 'INR',
            'revenue_minor' => $revenue,
            'cost_minor' => $cost,
            'profit_minor' => $revenue - $cost,
        ]);
        DB::table('call_ledger_entries')->where('id', $ledgerEntry->id)->update([
            'created_at' => $occurredAt,
            'updated_at' => $occurredAt,
        ]);
    }
}
