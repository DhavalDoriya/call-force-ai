<?php

namespace Tests\Feature;

use App\Models\Agent;
use App\Models\Organization;
use App\Models\User;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OrganizationApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_support_can_create_and_filter_organizations(): void
    {
        $support = User::factory()->create(['role' => 'support']);

        $this->actingAs($support)->postJson('/api/v1/admin/organizations', [
            'code' => 'ORG-NEW',
            'slug' => 'new-company',
            'name' => 'New Company',
            'email' => 'admin@new-company.test',
            'phone' => '+14155550100',
            'sms_enabled' => true,
        ])->assertCreated()
            ->assertJsonPath('data.name', 'New Company')
            ->assertJsonPath('data.features.sms_enabled', true);

        Organization::factory()->create(['name' => 'Other Company', 'sms_enabled' => false]);

        $this->actingAs($support)->getJson('/api/v1/admin/organizations?sms_enabled=1&per_page=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'New Company');
    }

    public function test_finance_can_read_but_cannot_create_organizations(): void
    {
        $finance = User::factory()->create(['role' => 'finance']);
        Organization::factory()->create();

        $this->actingAs($finance)->getJson('/api/v1/admin/organizations')->assertOk();

        $this->actingAs($finance)->postJson('/api/v1/admin/organizations', [
            'code' => 'ORG-NEW',
            'slug' => 'new-company',
            'name' => 'New Company',
            'email' => 'admin@new-company.test',
            'phone' => '+14155550100',
        ])->assertForbidden();
    }

    public function test_organization_csv_export_escapes_spreadsheet_formulas(): void
    {
        $support = User::factory()->create(['role' => 'support']);
        Organization::factory()->create(['name' => '=HYPERLINK("https://example.test")']);

        $response = $this->actingAs($support)->get('/api/v1/admin/organizations/export');

        $response->assertOk();
        $this->assertStringContainsString("'=HYPERLINK", $response->streamedContent());
    }

    public function test_organization_export_applies_the_list_filters(): void
    {
        $support = User::factory()->create(['role' => 'support']);
        Organization::factory()->create([
            'name' => 'Enabled Company',
            'status' => 'active',
            'sms_enabled' => true,
            'created_at' => '2026-11-15 10:00:00',
        ]);
        Organization::factory()->create([
            'name' => 'Disabled Company',
            'status' => 'inactive',
            'sms_enabled' => false,
            'created_at' => '2026-11-15 10:00:00',
        ]);

        $response = $this->actingAs($support)->get('/api/v1/admin/organizations/export?status=active&sms_enabled=1&created_from=2026-11-01&created_to=2026-11-30');

        $response->assertOk();
        $this->assertStringContainsString('Enabled Company', $response->streamedContent());
        $this->assertStringNotContainsString('Disabled Company', $response->streamedContent());
    }

    public function test_super_admin_can_view_organization_summary_with_recent_agents_and_wallet_transactions(): void
    {
        $admin = User::factory()->create([
            'role' => 'super_admin',
            'two_factor_confirmed_at' => now(),
        ]);
        $organization = Organization::factory()->create();
        $agent = Agent::factory()->for($organization)->create(['name' => 'Summary Agent']);
        $wallet = Wallet::query()->create([
            'organization_id' => $organization->id,
            'balance_credits' => 250,
            'credits_purchased' => 300,
            'credits_used' => 50,
        ]);
        WalletTransaction::query()->create([
            'wallet_id' => $wallet->id,
            'organization_id' => $organization->id,
            'type' => 'credit',
            'credits_delta' => 300,
            'balance_before' => 0,
            'balance_after' => 300,
            'idempotency_key' => 'organization-summary-credit',
            'created_by' => $admin->id,
        ]);

        $this->actingAs($admin)
            ->getJson("/api/v1/admin/organizations/{$organization->id}/summary")
            ->assertOk()
            ->assertJsonPath('data.organization.id', $organization->id)
            ->assertJsonPath('data.agents.0.id', $agent->id)
            ->assertJsonPath('data.wallet.balance_credits', 250)
            ->assertJsonPath('data.wallet.transactions.0.credits_delta', 300);
    }

    public function test_support_can_view_organization_summary_without_wallet_data(): void
    {
        $support = User::factory()->create(['role' => 'support']);
        $organization = Organization::factory()->create();
        Agent::factory()->for($organization)->create();
        $wallet = Wallet::query()->create([
            'organization_id' => $organization->id,
            'balance_credits' => 250,
            'credits_purchased' => 250,
            'credits_used' => 0,
        ]);

        $this->actingAs($support)
            ->getJson("/api/v1/admin/organizations/{$organization->id}/summary")
            ->assertOk()
            ->assertJsonPath('data.organization.id', $organization->id)
            ->assertJsonCount(1, 'data.agents')
            ->assertJsonPath('data.wallet', null);

        $this->assertNotNull($wallet->refresh());
    }
}
