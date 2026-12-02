<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\OrganizationInvitation;
use App\Models\OrganizationUser;
use App\Models\PaymentGatewaySetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class AuditLogTest extends TestCase
{
    use RefreshDatabase;

    public function test_audit_log_tracks_safe_changes_and_never_records_gateway_secrets(): void
    {
        $support = User::factory()->create(['role' => 'support']);
        $organization = Organization::factory()->create();
        $this->actingAs($support);
        $organization->update(['name' => 'Updated demo name']);

        PaymentGatewaySetting::query()->create([
            'provider' => 'stripe',
            'environment' => 'test',
            'secret_key' => 'sk_test_private',
            'webhook_secret' => 'whsec_private',
            'is_active' => true,
        ]);

        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $support->id,
            'action' => 'organization.updated',
            'entity_id' => $organization->id,
        ]);
        $gatewayLog = DB::table('audit_logs')->where('entity_type', PaymentGatewaySetting::class)->first();
        $this->assertNotNull($gatewayLog);
        $this->assertStringNotContainsString('sk_test_private', (string) $gatewayLog->new_values);
        $this->assertStringNotContainsString('whsec_private', (string) $gatewayLog->new_values);
    }

    public function test_audit_log_api_is_super_admin_only(): void
    {
        User::factory()->create(['role' => 'finance'])->forceFill([
            'two_factor_confirmed_at' => now(),
            'two_factor_secret' => 'secret',
        ])->save();
        $finance = User::query()->where('role', 'finance')->firstOrFail();
        $this->actingAs($finance)->getJson('/api/v1/admin/audit-logs')->assertForbidden();

        $admin = User::factory()->create([
            'role' => 'super_admin',
            'two_factor_confirmed_at' => now(),
            'two_factor_secret' => 'secret',
        ]);
        $this->actingAs($admin)->getJson('/api/v1/admin/audit-logs')->assertOk();
    }

    public function test_invitation_and_membership_access_changes_are_audited_without_token_hashes(): void
    {
        $admin = User::factory()->create(['role' => 'super_admin']);
        $organization = Organization::factory()->create();
        $member = User::factory()->create(['account_type' => 'organization']);
        $this->actingAs($admin);

        $invitation = OrganizationInvitation::query()->create([
            'organization_id' => $organization->id,
            'invited_by' => $admin->id,
            'email' => 'member@example.test',
            'role' => 'admin',
            'token_hash' => hash('sha256', 'never-log-this-token'),
            'expires_at' => now()->addHours(72),
        ]);
        $membership = OrganizationUser::query()->create([
            'organization_id' => $organization->id,
            'user_id' => $member->id,
            'role' => 'admin',
            'status' => 'active',
        ]);
        $membership->update(['status' => 'inactive']);

        $this->assertDatabaseHas('audit_logs', [
            'action' => 'organizationinvitation.created',
            'entity_id' => $invitation->id,
        ]);
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'organizationuser.updated',
            'entity_id' => $membership->id,
        ]);
        $this->assertStringNotContainsString('never-log-this-token', DB::table('audit_logs')
            ->where('entity_id', $invitation->id)->value('new_values'));
    }
}
