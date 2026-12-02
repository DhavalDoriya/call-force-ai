<?php

namespace Tests\Feature;

use App\Models\Agent;
use App\Models\Call;
use App\Models\CallLedgerEntry;
use App\Models\FinancialAdjustment;
use App\Models\Organization;
use App\Models\Package;
use App\Models\Payment;
use App\Models\User;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class FinancialAdjustmentApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_call_ledger_adjustment_and_reversal_are_immutable_and_affect_finance_reports(): void
    {
        $admin = $this->staff('super_admin');
        $finance = $this->staff('finance');
        [$organization, $entry] = $this->ledgerFixture();
        $originalRevenue = $entry->revenue_minor;
        $originalCost = $entry->cost_minor;

        $adjustment = $this->actingAs($admin)->postJson('/api/v1/admin/financial-adjustments', [
            'target_type' => 'call_ledger_entry',
            'target_id' => $entry->id,
            'adjustment_type' => 'adjustment',
            'revenue_delta_minor' => -200,
            'cost_delta_minor' => 50,
            'reason' => 'Correct call rate snapshot',
            'idempotency_key' => 'ledger-adjustment-1',
        ])->assertCreated()->assertJsonPath('data.profit_delta_minor', -250);

        $this->assertSame($originalRevenue, $entry->fresh()->revenue_minor);
        $this->assertSame($originalCost, $entry->fresh()->cost_minor);
        $this->actingAs($finance)->getJson('/api/v1/admin/finance/calls')
            ->assertOk()->assertJsonPath('data.0.revenue_minor', 800)->assertJsonPath('data.0.cost_minor', 300);
        $this->getJson('/api/v1/admin/finance/organizations')
            ->assertOk()->assertJsonPath('data.0.profit_minor', 500);

        $this->actingAs($admin)->postJson('/api/v1/admin/financial-adjustments', [
            'target_type' => 'financial_adjustment',
            'target_id' => $adjustment->json('data.id'),
            'adjustment_type' => 'reversal',
            'reason' => 'Reverse correction after review',
            'idempotency_key' => 'ledger-reversal-1',
        ])->assertCreated()->assertJsonPath('data.profit_delta_minor', 250);

        $this->actingAs($finance)->getJson('/api/v1/admin/finance/calls')
            ->assertOk()->assertJsonPath('data.0.revenue_minor', $originalRevenue)
            ->assertJsonPath('data.0.cost_minor', $originalCost);
        $this->assertSame(2, FinancialAdjustment::query()->count());
    }

    public function test_wallet_adjustment_and_payment_reversal_create_immutable_transactions_once(): void
    {
        $admin = $this->staff('super_admin');
        $organization = Organization::factory()->create();
        $wallet = Wallet::query()->create(['organization_id' => $organization->id, 'balance_credits' => 30]);
        $payment = Payment::query()->create([
            'organization_id' => $organization->id,
            'package_id' => $this->createPackage()->id,
            'provider' => 'stripe',
            'status' => 'paid',
            'package_name' => 'Starter',
            'amount_minor' => 10000,
            'currency' => 'INR',
            'credits' => 10,
            'paid_at' => now(),
        ]);

        $this->actingAs($admin)->postJson('/api/v1/admin/financial-adjustments', [
            'target_type' => 'wallet',
            'target_id' => $wallet->id,
            'adjustment_type' => 'adjustment',
            'credits_delta' => 5,
            'reason' => 'Restore support-approved credits',
            'idempotency_key' => 'wallet-adjustment-1',
        ])->assertCreated()->assertJsonPath('data.credits_delta', 5);

        $payload = [
            'target_type' => 'payment',
            'target_id' => $payment->id,
            'adjustment_type' => 'reversal',
            'reason' => 'Reverse duplicate purchase credit',
            'idempotency_key' => 'payment-reversal-1',
        ];
        $this->postJson('/api/v1/admin/financial-adjustments', $payload)
            ->assertCreated()->assertJsonPath('data.credits_delta', -10);
        $this->postJson('/api/v1/admin/financial-adjustments', $payload)->assertCreated();

        $this->assertSame(25, (int) $wallet->fresh()->balance_credits);
        $this->assertSame('paid', $payment->fresh()->status);
        $this->assertSame(2, WalletTransaction::query()->whereNotNull('financial_adjustment_id')->count());
        $this->assertSame(2, FinancialAdjustment::query()->count());
    }

    public function test_only_super_admin_can_write_adjustments_and_support_cannot_read_packages(): void
    {
        $support = $this->staff('support');
        $finance = $this->staff('finance');
        $this->createPackage(['status' => 'inactive']);

        $this->actingAs($support)->getJson('/api/v1/admin/packages')->assertForbidden();
        $this->actingAs($finance)->getJson('/api/v1/admin/packages')->assertOk();
        $this->actingAs($finance)->postJson('/api/v1/admin/financial-adjustments', [])->assertForbidden();
        $this->actingAs($support)->getJson('/api/v1/admin/financial-adjustments')->assertForbidden();
    }

    public function test_adjustment_cannot_make_wallet_negative_or_repeat_a_payment_reversal(): void
    {
        $admin = $this->staff('super_admin');
        $organization = Organization::factory()->create();
        $wallet = Wallet::query()->create(['organization_id' => $organization->id, 'balance_credits' => 4]);
        $payment = Payment::query()->create([
            'organization_id' => $organization->id,
            'provider' => 'stripe',
            'status' => 'paid',
            'package_name' => 'Starter',
            'amount_minor' => 10000,
            'currency' => 'INR',
            'credits' => 10,
            'paid_at' => now(),
        ]);

        $this->actingAs($admin)->postJson('/api/v1/admin/financial-adjustments', [
            'target_type' => 'wallet',
            'target_id' => $wallet->id,
            'adjustment_type' => 'adjustment',
            'credits_delta' => -5,
            'reason' => 'Correct overissued credits',
            'idempotency_key' => 'wallet-negative-1',
        ])->assertStatus(409);

        $payload = [
            'target_type' => 'payment',
            'target_id' => $payment->id,
            'adjustment_type' => 'reversal',
            'reason' => 'Reverse duplicate purchase credit',
            'idempotency_key' => 'payment-reversal-failed-1',
        ];
        $this->postJson('/api/v1/admin/financial-adjustments', $payload)->assertStatus(409);
        $this->assertSame(4, (int) $wallet->fresh()->balance_credits);
        $this->assertSame(0, FinancialAdjustment::query()->count());
    }

    /** @return array{Organization, CallLedgerEntry} */
    private function ledgerFixture(): array
    {
        $organization = Organization::factory()->create();
        $agent = Agent::factory()->create(['organization_id' => $organization->id]);
        $call = Call::query()->create([
            'organization_id' => $organization->id,
            'agent_id' => $agent->id,
            'status' => 'ended',
            'direction' => 'outbound',
            'started_at' => now(),
            'ended_at' => now(),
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

        return [$organization, $entry];
    }

    private function staff(string $role): User
    {
        return User::factory()->create([
            'account_type' => 'staff',
            'role' => $role,
            'two_factor_secret' => $role === 'super_admin' ? 'JBSWY3DPEHPK3PXP' : null,
            'two_factor_recovery_codes' => [],
            'two_factor_confirmed_at' => $role === 'super_admin' ? now() : null,
        ]);
    }

    /** @param array<string, mixed> $overrides */
    private function createPackage(array $overrides = []): Package
    {
        return Package::query()->create(array_merge([
            'code' => 'TEST-PACKAGE-'.uniqid(),
            'name' => 'Test package',
            'price_minor' => 1000,
            'currency' => 'INR',
            'credits' => 10,
            'status' => 'active',
        ], $overrides));
    }
}
