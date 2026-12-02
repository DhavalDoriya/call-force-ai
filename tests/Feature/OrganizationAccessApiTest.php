<?php

namespace Tests\Feature;

use App\Models\Agent;
use App\Models\Organization;
use App\Models\OrganizationInvitation;
use App\Models\OrganizationPhoneNumber;
use App\Models\OrganizationUser;
use App\Models\Payment;
use App\Models\User;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OrganizationAccessApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_super_admin_invites_organization_user_with_single_use_expiring_token(): void
    {
        $admin = $this->superAdmin();
        $organization = Organization::factory()->create(['status' => 'active']);

        $response = $this->actingAs($admin)->postJson('/api/v1/admin/organizations/'.$organization->id.'/users', [
            'email' => ' New.User@Example.Test ',
            'role' => 'admin',
        ])->assertCreated()->assertJsonPath('data.invitation.email', 'new.user@example.test');

        $invitation = OrganizationInvitation::query()->firstOrFail();
        $this->assertArrayNotHasKey('token', $response->json('data.invitation'));
        $this->assertNotSame('new.user@example.test', $invitation->token_hash);
        $this->assertTrue($invitation->expires_at->between(now()->addHours(71), now()->addHours(73)));

        parse_str((string) parse_url($response->json('data.accept_url'), PHP_URL_QUERY), $query);
        $acceptPayload = [
            'token' => $query['token'],
            'name' => 'New User',
            'password' => 'strong-password',
            'password_confirmation' => 'strong-password',
        ];
        $this->postJson('/api/v1/auth/invitations/accept', $acceptPayload)->assertCreated()
            ->assertJsonPath('data.email', 'new.user@example.test');
        $this->postJson('/api/v1/auth/invitations/accept', $acceptPayload)->assertUnprocessable();

        $this->assertSame(hash('sha256', $query['token']), $invitation->fresh()->token_hash);
        $this->assertDatabaseHas('organization_users', [
            'organization_id' => $organization->id,
            'user_id' => User::query()->where('email', 'new.user@example.test')->value('id'),
            'role' => 'admin',
            'status' => 'active',
        ]);
    }

    public function test_support_cannot_invite_members_and_revoked_invitation_can_be_reissued(): void
    {
        $support = User::factory()->create(['account_type' => 'staff', 'role' => 'support']);
        $admin = $this->superAdmin();
        $organization = Organization::factory()->create(['status' => 'active']);

        $this->actingAs($support)->postJson('/api/v1/admin/organizations/'.$organization->id.'/users', [
            'email' => 'invitee@example.test',
        ])->assertForbidden();

        $invite = $this->actingAs($admin)->postJson('/api/v1/admin/organizations/'.$organization->id.'/users', [
            'email' => 'invitee@example.test',
        ])->assertCreated();
        $invitationId = $invite->json('data.invitation.id');
        $this->deleteJson('/api/v1/admin/organizations/'.$organization->id.'/invitations/'.$invitationId)->assertOk();

        parse_str((string) parse_url($invite->json('data.accept_url'), PHP_URL_QUERY), $query);
        $this->postJson('/api/v1/auth/invitations/accept', [
            'token' => $query['token'],
            'name' => 'Invitee',
            'password' => 'strong-password',
            'password_confirmation' => 'strong-password',
        ])->assertUnprocessable();

        $reissued = $this->postJson('/api/v1/admin/organizations/'.$organization->id.'/invitations/'.$invitationId.'/reissue')
            ->assertOk();
        $this->assertNotSame($invite->json('data.accept_url'), $reissued->json('data.accept_url'));
        $this->assertNull(OrganizationInvitation::query()->findOrFail($invitationId)->revoked_at);
    }

    public function test_organization_agent_number_wallet_and_payment_reads_stay_in_membership_scope(): void
    {
        [$user, $organization] = $this->organizationFixture();
        $otherOrganization = Organization::factory()->create(['status' => 'active']);
        $agent = Agent::factory()->create([
            'organization_id' => $organization->id,
            'status' => 'active',
            'call_direction' => 'outbound',
        ]);
        Agent::factory()->create([
            'organization_id' => $otherOrganization->id,
            'status' => 'active',
            'call_direction' => 'outbound',
        ]);
        $number = OrganizationPhoneNumber::query()->create([
            'organization_id' => $organization->id,
            'phone_e164' => '+14155550001',
            'direction' => 'outbound',
            'status' => 'active',
        ]);
        OrganizationPhoneNumber::query()->create([
            'organization_id' => $otherOrganization->id,
            'phone_e164' => '+14155550002',
            'direction' => 'outbound',
            'status' => 'active',
        ]);
        $wallet = Wallet::query()->create(['organization_id' => $organization->id, 'balance_credits' => 25]);
        WalletTransaction::query()->create([
            'wallet_id' => $wallet->id,
            'organization_id' => $organization->id,
            'type' => 'credit',
            'credits_delta' => 25,
            'balance_before' => 0,
            'balance_after' => 25,
            'idempotency_key' => 'test-credit-1',
        ]);
        Payment::query()->create([
            'organization_id' => $organization->id,
            'provider' => 'stripe',
            'status' => 'paid',
            'package_name' => 'Starter',
            'amount_minor' => 10000,
            'currency' => 'INR',
            'credits' => 25,
        ]);
        Payment::query()->create([
            'organization_id' => $otherOrganization->id,
            'provider' => 'stripe',
            'status' => 'paid',
            'package_name' => 'Other',
            'amount_minor' => 10000,
            'currency' => 'INR',
            'credits' => 25,
        ]);

        $this->actingAs($user)->getJson('/api/v1/organization/agents')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $agent->id);
        $this->getJson('/api/v1/organization/phone-numbers')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $number->id);
        $this->getJson('/api/v1/organization/wallet')->assertOk()
            ->assertJsonPath('data.balance_credits', 25);
        $this->getJson('/api/v1/organization/wallet/transactions')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.balance_after', 25);
        $this->getJson('/api/v1/organization/payments')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/organization/wallet?organization_id='.$otherOrganization->id)->assertNotFound();
    }

    public function test_organization_member_can_read_payment_history_but_not_wallet_details(): void
    {
        [$admin, $organization] = $this->organizationFixture();
        $member = User::factory()->create(['account_type' => 'organization', 'role' => 'organization_member']);
        OrganizationUser::query()->create([
            'organization_id' => $organization->id,
            'user_id' => $member->id,
            'role' => 'member',
            'status' => 'active',
        ]);
        Wallet::query()->create(['organization_id' => $organization->id, 'balance_credits' => 25]);
        Payment::query()->create([
            'organization_id' => $organization->id,
            'provider' => 'stripe',
            'status' => 'paid',
            'package_name' => 'Starter',
            'amount_minor' => 10000,
            'currency' => 'INR',
            'credits' => 25,
        ]);

        $this->actingAs($member)->getJson('/api/v1/organization/wallet')->assertNotFound();
        $this->getJson('/api/v1/organization/wallet/transactions')->assertNotFound();
        $this->getJson('/api/v1/organization/payments')->assertOk()->assertJsonCount(1, 'data');
        $this->actingAs($admin)->getJson('/api/v1/organization/wallet')->assertOk();
    }

    public function test_finance_can_filter_and_export_staff_payments_but_support_cannot(): void
    {
        $finance = User::factory()->create(['account_type' => 'staff', 'role' => 'finance']);
        $support = User::factory()->create(['account_type' => 'staff', 'role' => 'support']);
        $organization = Organization::factory()->create(['name' => '=Formula']);
        Payment::query()->create([
            'organization_id' => $organization->id,
            'provider' => 'stripe',
            'status' => 'paid',
            'package_name' => 'Starter',
            'amount_minor' => 10000,
            'currency' => 'INR',
            'credits' => 25,
        ]);

        $this->actingAs($finance)->getJson('/api/v1/admin/payments?status=paid')->assertOk()
            ->assertJsonCount(1, 'data')->assertJsonPath('data.0.organization.name', '=Formula');
        $export = $this->actingAs($finance)->get('/api/v1/admin/payments/export?status=paid')->assertOk();
        $this->assertStringContainsString("'=Formula", $export->streamedContent());
        $this->actingAs($support)->getJson('/api/v1/admin/payments')->assertForbidden();
        $this->actingAs($support)->get('/api/v1/admin/payments/export')->assertForbidden();
    }

    /** @return array{User, Organization} */
    private function organizationFixture(): array
    {
        $user = User::factory()->create(['account_type' => 'organization']);
        $organization = Organization::factory()->create(['status' => 'active']);
        OrganizationUser::query()->create([
            'organization_id' => $organization->id,
            'user_id' => $user->id,
            'role' => 'admin',
            'status' => 'active',
        ]);

        return [$user, $organization];
    }

    private function superAdmin(): User
    {
        return User::factory()->create([
            'account_type' => 'staff',
            'role' => 'super_admin',
            'two_factor_secret' => 'JBSWY3DPEHPK3PXP',
            'two_factor_recovery_codes' => [],
            'two_factor_confirmed_at' => now(),
        ]);
    }
}
