<?php

namespace Tests\Feature;

use App\Models\Agent;
use App\Models\Call;
use App\Models\CallLedgerEntry;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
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

    private function createLedgerEntry(Organization $organization, Agent $agent, int $revenue, int $cost): void
    {
        $call = Call::query()->create([
            'organization_id' => $organization->id,
            'agent_id' => $agent->id,
            'status' => 'ended',
            'direction' => 'outbound',
            'started_at' => now(),
            'ended_at' => now(),
        ]);

        CallLedgerEntry::query()->create([
            'call_id' => $call->id,
            'organization_id' => $organization->id,
            'agent_id' => $agent->id,
            'currency' => 'INR',
            'revenue_minor' => $revenue,
            'cost_minor' => $cost,
            'profit_minor' => $revenue - $cost,
        ]);
    }
}
