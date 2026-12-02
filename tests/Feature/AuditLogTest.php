<?php

namespace Tests\Feature;

use App\Models\Organization;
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
}
