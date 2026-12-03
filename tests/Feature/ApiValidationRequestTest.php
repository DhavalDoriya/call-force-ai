<?php

namespace Tests\Feature;

use App\Models\Agent;
use App\Models\Campaign;
use App\Models\Organization;
use App\Models\OrganizationPhoneNumber;
use App\Models\OrganizationUser;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ApiValidationRequestTest extends TestCase
{
    use RefreshDatabase;

    public function test_staff_filter_requests_reject_invalid_values(): void
    {
        $admin = User::factory()->create(['role' => 'super_admin']);
        $finance = User::factory()->create(['role' => 'finance']);
        $support = User::factory()->create(['role' => 'support']);

        $this->actingAs($support)->getJson('/api/v1/admin/agents?sort_by=invalid')->assertUnprocessable();
        $this->actingAs($support)->getJson('/api/v1/admin/agents?status=invalid')->assertUnprocessable();
        $this->actingAs($admin)->getJson('/api/v1/admin/audit-logs?sort_dir=invalid')->assertUnprocessable();
        $this->actingAs($support)->getJson('/api/v1/admin/campaigns?status=invalid')->assertUnprocessable();
        $this->actingAs($support)->getJson('/api/v1/admin/organizations?status=invalid')->assertUnprocessable();
        $this->actingAs($support)->getJson('/api/v1/admin/organizations/export?created_from=2026-12-02&created_to=2026-12-01')->assertUnprocessable();
        $this->actingAs($support)->postJson('/api/v1/admin/organizations/bulk-actions', [
            'action' => 'invalid',
            'ids' => [Organization::factory()->create()->id],
        ])->assertUnprocessable();
        $this->actingAs($finance)->getJson('/api/v1/admin/packages?status=invalid')->assertUnprocessable();
        $this->actingAs($finance)->getJson('/api/v1/admin/financial-adjustments?target_type=invalid')->assertUnprocessable();
        $this->actingAs($finance)->getJson('/api/v1/admin/finance/calls?from=2026-12-02&to=2026-12-01')->assertUnprocessable();
        $this->actingAs($finance)->getJson('/api/v1/admin/dashboard/finance-series?from=2026-12-02&to=2026-12-01')->assertUnprocessable();
        $this->actingAs($finance)->getJson('/api/v1/admin/payments?status=invalid')->assertUnprocessable();
        $this->actingAs($finance)->getJson('/api/v1/admin/payments/export?provider='.str_repeat('x', 33))->assertUnprocessable();
        $this->actingAs($admin)->postJson('/api/v1/admin/payment-gateway/test', ['provider' => 'invalid'])->assertUnprocessable();
    }

    public function test_organization_filter_requests_reject_invalid_values(): void
    {
        $user = User::factory()->create(['account_type' => 'organization']);
        $organization = Organization::factory()->create(['status' => 'active']);
        OrganizationUser::query()->create([
            'organization_id' => $organization->id,
            'user_id' => $user->id,
            'role' => 'owner',
            'status' => 'active',
        ]);
        $agent = Agent::factory()->create([
            'organization_id' => $organization->id,
            'status' => 'active',
            'call_direction' => 'outbound',
        ]);
        $number = OrganizationPhoneNumber::query()->create([
            'organization_id' => $organization->id,
            'phone_e164' => '+14155550000',
            'direction' => 'outbound',
            'status' => 'active',
        ]);
        $campaign = Campaign::query()->create([
            'organization_id' => $organization->id,
            'agent_id' => $agent->id,
            'outbound_number_id' => $number->id,
            'created_by' => $user->id,
            'name' => 'Validation campaign',
            'outbound_number_snapshot' => $number->phone_e164,
        ]);

        $this->actingAs($user)->getJson('/api/v1/organization/campaigns?status=invalid')->assertUnprocessable();
        $this->getJson('/api/v1/organization/campaigns/'.$campaign->id.'/contacts?per_page=0')->assertUnprocessable();
        $this->getJson('/api/v1/organization/agents?organization_id=invalid')->assertUnprocessable();
        $this->getJson('/api/v1/organization/phone-numbers?per_page=0')->assertUnprocessable();
        $this->getJson('/api/v1/organization/payments?sort_by=invalid')->assertUnprocessable();
        $this->getJson('/api/v1/organization/wallet/transactions?per_page=0')->assertUnprocessable();
    }

    public function test_two_factor_requests_validate_payloads_before_processing(): void
    {
        $admin = User::factory()->create(['role' => 'super_admin']);

        $this->actingAs($admin)->postJson('/api/v1/admin/two-factor/confirm', ['code' => '12'])->assertUnprocessable();
        $this->postJson('/api/v1/admin/two-factor/disable', ['password' => 'password', 'code' => '12'])->assertUnprocessable();
        $this->postJson('/api/v1/auth/two-factor/verify', [])->assertUnprocessable();
    }
}
