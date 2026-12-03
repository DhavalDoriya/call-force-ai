<?php

namespace Database\Seeders;

use App\Models\Agent;
use App\Models\Campaign;
use App\Models\CampaignContact;
use App\Models\Organization;
use App\Models\OrganizationPhoneNumber;
use App\Models\OrganizationUser;
use App\Models\Package;
use App\Models\Payment;
use App\Models\PaymentGatewaySetting;
use App\Models\User;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class DemoDataSeeder extends Seeder
{
    public function run(): void
    {
        $users = $this->seedUsers();
        $organizations = $this->seedOrganizations($users['admin']);
        $agents = $this->seedAgents($organizations, $users['admin']);
        $packages = $this->seedPackages();

        $this->seedOrganizationOwner($users['owner'], $organizations[0]);
        $this->seedOrganizationMember($users['member'], $organizations[0]);
        $this->seedPayments($organizations, $packages);
        $this->seedCalls($organizations, $agents);
        $this->seedCampaigns($organizations, $agents, $users['admin']);
        $this->seedAuditLogs($users['admin'], $organizations);

        PaymentGatewaySetting::query()->firstOrCreate(['provider' => 'stripe'], [
            'environment' => 'test',
            'is_active' => false,
        ]);

        $this->command?->info('Call Force AI demo data is ready.');
        $this->command?->line('Staff: admin@example.test, finance@example.test, support@example.test');
        $this->command?->line('Organization owner: organization.owner@example.test');
        $this->command?->line('Organization member: organization.member@example.test');
        $this->command?->line('Password for each demo account: testuser@123');
    }

    /**
     * @return array{admin: User, finance: User, support: User, owner: User, member: User}
     */
    private function seedUsers(): array
    {
        $defaults = [
            'admin' => ['Demo Super Admin', 'admin@example.test', 'staff', 'super_admin'],
            'finance' => ['Demo Finance', 'finance@example.test', 'staff', 'finance'],
            'support' => ['Demo Support', 'support@example.test', 'staff', 'support'],
            'owner' => ['Demo Organization Owner', 'organization.owner@example.test', 'organization', 'organization_admin'],
            'member' => ['Demo Organization Member', 'organization.member@example.test', 'organization', 'organization_member'],
        ];
        $users = [];

        foreach ($defaults as $key => [$name, $email, $accountType, $role]) {
            $users[$key] = User::query()->updateOrCreate(['email' => $email], [
                'name' => $name,
                'password' => 'testuser@123',
                'account_type' => $accountType,
                'status' => 'active',
                'role' => $role,
            ]);
        }

        return $users;
    }

    /**
     * @return array<int, Organization>
     */
    private function seedOrganizations(User $admin): array
    {
        $organizations = [];

        for ($index = 1; $index <= 50; $index++) {
            $organization = Organization::query()->updateOrCreate(['code' => sprintf('ORG-%04d', $index)], [
                'slug' => sprintf('organization-%04d', $index),
                'name' => sprintf('Demo Organization %02d', $index),
                'email' => sprintf('contact%02d@example.test', $index),
                'phone' => sprintf('+1415555%04d', $index),
                'status' => $index === 1 ? 'active' : match ($index % 10) {
                    0 => 'suspended',
                    2, 3 => 'inactive',
                    default => 'active',
                },
                'sms_enabled' => $index % 2 === 0,
                'call_transfer_enabled' => $index % 3 === 0,
                'caller_memory_enabled' => $index % 4 === 0,
                'currency' => 'INR',
                'max_concurrent_calls' => 3,
                'created_by' => $admin->id,
            ]);
            OrganizationPhoneNumber::query()->firstOrCreate([
                'organization_id' => $organization->id,
                'phone_e164' => $organization->phone,
            ], [
                'label' => 'Demo outbound number',
                'direction' => 'outbound',
                'status' => 'active',
                'is_default' => true,
                'verified_at' => now(),
            ]);
            OrganizationPhoneNumber::query()->firstOrCreate([
                'organization_id' => $organization->id,
                'phone_e164' => sprintf('+1415556%04d', $index),
            ], [
                'label' => 'Secondary demo outbound number',
                'direction' => 'outbound',
                'status' => 'active',
                'is_default' => false,
                'verified_at' => now(),
            ]);
            $organizations[] = $organization;
        }

        return $organizations;
    }

    /**
     * @param  array<int, Organization>  $organizations
     * @return array<int, Agent>
     */
    private function seedAgents(array $organizations, User $admin): array
    {
        $agents = [];

        foreach ($organizations as $organizationIndex => $organization) {
            for ($agentNumber = 1; $agentNumber <= 4; $agentNumber++) {
                $number = ($organizationIndex * 4) + $agentNumber;
                $agents[] = Agent::query()->updateOrCreate(['code' => sprintf('AG-%04d', $number)], [
                    'organization_id' => $organization->id,
                    'name' => sprintf('Demo Voice Agent %04d', $number),
                    'phone_e164' => $organization->phone,
                    'voice_provider' => 'demo',
                    'voice_id' => 'demo-en-us',
                    'voice_name' => 'Demo Voice',
                    'languages' => ['en', 'hi'],
                    'call_direction' => $agentNumber === 4 ? 'both' : 'outbound',
                    'call_type' => $agentNumber % 2 === 0 ? 'sip' : 'web',
                    'status' => $agentNumber === 4 ? 'inactive' : 'active',
                    'caller_memory_enabled' => $organization->caller_memory_enabled,
                    'call_transfer_enabled' => $organization->call_transfer_enabled,
                    'transfer_phone_e164' => $organization->call_transfer_enabled ? $organization->phone : null,
                    'created_by' => $admin->id,
                ]);
            }
        }

        return $agents;
    }

    /**
     * @return array<int, Package>
     */
    private function seedPackages(): array
    {
        $rows = [
            ['STARTER', 'Starter', 10000, 100],
            ['GROWTH', 'Growth', 25000, 300],
            ['SCALE', 'Scale', 50000, 700],
            ['BUSINESS', 'Business', 100000, 1600],
            ['ENTERPRISE', 'Enterprise', 250000, 4500],
        ];
        $packages = [];

        foreach ($rows as $sortOrder => [$code, $name, $priceMinor, $credits]) {
            $packages[] = Package::query()->updateOrCreate(['code' => $code], [
                'name' => $name,
                'description' => $name.' demo credit package',
                'price_minor' => $priceMinor,
                'currency' => 'INR',
                'credits' => $credits,
                'validity_days' => 365,
                'status' => 'active',
                'sort_order' => $sortOrder + 1,
            ]);
        }

        return $packages;
    }

    private function seedOrganizationOwner(User $owner, Organization $organization): void
    {
        OrganizationUser::query()->firstOrCreate([
            'organization_id' => $organization->id,
            'user_id' => $owner->id,
        ], ['role' => 'admin', 'status' => 'active']);
    }

    private function seedOrganizationMember(User $member, Organization $organization): void
    {
        OrganizationUser::query()->firstOrCreate([
            'organization_id' => $organization->id,
            'user_id' => $member->id,
        ], ['role' => 'member', 'status' => 'active']);
    }

    /**
     * @param  array<int, Organization>  $organizations
     * @param  array<int, Package>  $packages
     */
    private function seedPayments(array $organizations, array $packages): void
    {
        foreach ($organizations as $organizationIndex => $organization) {
            $wallet = Wallet::query()->firstOrCreate(['organization_id' => $organization->id]);

            for ($paymentNumber = 1; $paymentNumber <= 2; $paymentNumber++) {
                $package = $packages[($organizationIndex + $paymentNumber) % count($packages)];
                $payment = Payment::query()->firstOrCreate([
                    'idempotency_key' => sprintf('demo-payment-%s-%d', $organization->code, $paymentNumber),
                ], [
                    'organization_id' => $organization->id,
                    'package_id' => $package->id,
                    'provider' => 'stripe',
                    'provider_session_id' => sprintf('cs_demo_%04d_%d', $organizationIndex + 1, $paymentNumber),
                    'provider_payment_id' => sprintf('pi_demo_%04d_%d', $organizationIndex + 1, $paymentNumber),
                    'status' => 'paid',
                    'package_name' => $package->name,
                    'amount_minor' => $package->price_minor,
                    'currency' => $package->currency,
                    'credits' => $package->credits,
                    'paid_at' => now()->subDays($paymentNumber * 8),
                    'metadata' => ['demo' => true],
                ]);

                if (WalletTransaction::query()->where('payment_id', $payment->id)->exists()) {
                    continue;
                }

                DB::transaction(function () use ($payment, $organization, $wallet): void {
                    $lockedWallet = Wallet::query()->whereKey($wallet->id)->lockForUpdate()->firstOrFail();
                    $balanceBefore = (int) $lockedWallet->balance_credits;
                    $balanceAfter = $balanceBefore + (int) $payment->credits;
                    WalletTransaction::query()->firstOrCreate([
                        'idempotency_key' => 'payment:'.$payment->id,
                    ], [
                        'wallet_id' => $lockedWallet->id,
                        'organization_id' => $organization->id,
                        'payment_id' => $payment->id,
                        'type' => 'credit',
                        'credits_delta' => $payment->credits,
                        'balance_before' => $balanceBefore,
                        'balance_after' => $balanceAfter,
                    ]);
                    $lockedWallet->update([
                        'balance_credits' => $balanceAfter,
                        'credits_purchased' => (int) $lockedWallet->credits_purchased + (int) $payment->credits,
                    ]);
                });
            }
        }
    }

    /**
     * @param  array<int, Organization>  $organizations
     * @param  array<int, Agent>  $agents
     */
    private function seedCalls(array $organizations, array $agents): void
    {
        $start = (int) DB::table('calls')->count();
        $remaining = max(0, 20000 - $start);

        if ($remaining === 0) {
            return;
        }

        $wallets = Wallet::query()->get()->keyBy('organization_id');
        $balances = $wallets->mapWithKeys(fn (Wallet $wallet): array => [$wallet->organization_id => (int) $wallet->balance_credits])->all();
        $creditsUsed = $wallets->mapWithKeys(fn (Wallet $wallet): array => [$wallet->organization_id => (int) $wallet->credits_used])->all();
        $next = $start;

        while ($remaining > 0) {
            $size = min(40, $remaining);
            $calls = [];
            $entries = [];
            $transactions = [];
            $updatedWallets = [];

            for ($offset = 0; $offset < $size; $offset++) {
                $index = $next + $offset;
                $organizationIndex = $index % count($organizations);
                $organization = $organizations[$organizationIndex];
                $agent = $agents[$organizationIndex * 4 + ($index % 4)];
                $answered = $index % 5 !== 0;
                $duration = $answered ? ($index % 3 === 0 ? 300 : 60) : 0;
                $revenue = $answered ? 1000 : 0;
                $cost = $answered ? (int) ceil($duration / 60) * 250 : 0;
                $credits = 0;
                $status = $answered ? 'ended' : match ($index % 4) {
                    0 => 'declined',
                    1 => 'unanswered',
                    2 => 'failed',
                    default => 'cancelled',
                };

                if ($answered && $balances[$organization->id] > 0) {
                    $credits = 1;
                } elseif ($answered) {
                    $status = 'failed';
                    $revenue = 0;
                    $cost = 0;
                }

                $callId = (string) Str::uuid();
                $createdAt = CarbonImmutable::now()->subMonths($index % 12)->subDays($index % 26);
                $createdAtString = $createdAt->toDateTimeString();
                $endedAt = $createdAt->addSeconds($duration)->toDateTimeString();
                $calls[] = [
                    'id' => $callId,
                    'organization_id' => $organization->id,
                    'agent_id' => $agent->id,
                    'campaign_id' => null,
                    'campaign_contact_id' => null,
                    'attempt_number' => 1,
                    'direction' => 'outbound',
                    'status' => $status,
                    'from_phone_e164' => $organization->phone,
                    'to_phone_e164' => sprintf('+1617555%04d', ($index % 9999) + 1),
                    'duration_seconds' => $duration,
                    'credits_charged' => $credits,
                    'revenue_rate_minor' => 1000,
                    'cost_per_minute_minor' => 250,
                    'started_at' => $createdAtString,
                    'ended_at' => $endedAt,
                    'failure_reason' => $status === 'failed' ? 'Demo call failed.' : null,
                    'created_at' => $createdAtString,
                    'updated_at' => $endedAt,
                ];
                $entries[] = [
                    'id' => (string) Str::uuid(),
                    'call_id' => $callId,
                    'organization_id' => $organization->id,
                    'agent_id' => $agent->id,
                    'currency' => $organization->currency,
                    'revenue_minor' => $revenue,
                    'cost_minor' => $cost,
                    'profit_minor' => $revenue - $cost,
                    'credits_charged' => $credits,
                    'revenue_rate_minor' => 1000,
                    'cost_per_minute_minor' => 250,
                    'created_at' => $createdAtString,
                    'updated_at' => $endedAt,
                ];

                if ($credits > 0) {
                    $wallet = $wallets->get($organization->id);
                    $before = $balances[$organization->id];
                    $after = $before - $credits;
                    $transactions[] = [
                        'id' => (string) Str::uuid(),
                        'wallet_id' => $wallet->id,
                        'organization_id' => $organization->id,
                        'payment_id' => null,
                        'call_id' => $callId,
                        'type' => 'debit',
                        'credits_delta' => -$credits,
                        'balance_before' => $before,
                        'balance_after' => $after,
                        'idempotency_key' => 'call:'.$callId,
                        'created_by' => null,
                        'created_at' => $createdAtString,
                        'updated_at' => $endedAt,
                    ];
                    $balances[$organization->id] = $after;
                    $creditsUsed[$organization->id] += $credits;
                    $updatedWallets[$organization->id] = [
                        'balance_credits' => $after,
                        'credits_used' => $creditsUsed[$organization->id],
                    ];
                }
            }

            DB::transaction(function () use ($calls, $entries, $transactions, $updatedWallets): void {
                DB::table('calls')->insert($calls);
                DB::table('call_ledger_entries')->insert($entries);
                if ($transactions !== []) {
                    DB::table('wallet_transactions')->insert($transactions);
                }
                foreach ($updatedWallets as $organizationId => $values) {
                    DB::table('wallets')->where('organization_id', $organizationId)->update($values);
                }
            });

            $next += $size;
            $remaining -= $size;
        }
    }

    /**
     * @param  array<int, Organization>  $organizations
     * @param  array<int, Agent>  $agents
     */
    private function seedCampaigns(array $organizations, array $agents, User $admin): void
    {
        $activeOrganizationIndexes = [0, 3, 4, 5, 6, 7, 8, 10, 13, 14];

        foreach ($activeOrganizationIndexes as $campaignIndex => $organizationIndex) {
            $organization = $organizations[$organizationIndex];
            $phoneNumber = OrganizationPhoneNumber::query()->where('organization_id', $organization->id)->firstOrFail();
            $campaign = Campaign::query()->firstOrCreate(['name' => 'Demo Campaign '.($campaignIndex + 1)], [
                'organization_id' => $organization->id,
                'agent_id' => $agents[$organizationIndex * 4]->id,
                'outbound_number_id' => $phoneNumber->id,
                'created_by' => $admin->id,
                'description' => 'Seeded campaign outcomes for the demo.',
                'status' => 'completed',
                'outbound_number_snapshot' => $phoneNumber->phone_e164,
                'source_filename' => 'demo-contacts.csv',
                'import_summary' => ['accepted_count' => 100, 'rejected_count' => 0, 'rejected_rows' => []],
                'contact_count' => 100,
                'max_attempts' => 3,
                'retry_delay_seconds' => 60,
                'started_at' => now()->subDays(3),
                'completed_at' => now()->subDays(2),
            ]);

            for ($contactNumber = 1; $contactNumber <= 100; $contactNumber++) {
                CampaignContact::query()->firstOrCreate([
                    'campaign_id' => $campaign->id,
                    'phone_e164' => sprintf('+1617555%04d', ($campaignIndex * 100) + $contactNumber),
                ], [
                    'organization_id' => $organization->id,
                    'name' => sprintf('Demo Contact %03d', $contactNumber),
                    'context' => 'Seeded demo prospect.',
                    'custom_data' => ['source' => 'demo'],
                    'status' => match ($contactNumber % 5) {
                        0 => 'unanswered',
                        1 => 'declined',
                        2 => 'failed',
                        default => 'ended',
                    },
                    'attempts' => ($contactNumber % 3) + 1,
                    'total_duration_seconds' => $contactNumber % 5 === 0 ? 0 : 60,
                    'completed_at' => now()->subDays(2),
                ]);
            }
        }
    }

    /** @param array<int, Organization> $organizations */
    private function seedAuditLogs(User $admin, array $organizations): void
    {
        $existing = (int) DB::table('audit_logs')->where('action', 'like', 'demo.%')->count();
        $remaining = max(0, 100 - $existing);

        if ($remaining === 0) {
            return;
        }

        $logs = [];
        for ($offset = 0; $offset < $remaining; $offset++) {
            $index = $existing + $offset;
            $organization = $organizations[$index % count($organizations)];
            $logs[] = [
                'id' => (string) Str::uuid(),
                'user_id' => $admin->id,
                'action' => 'demo.organization.viewed',
                'entity_type' => Organization::class,
                'entity_id' => $organization->id,
                'old_values' => null,
                'new_values' => json_encode(['organization_code' => $organization->code], JSON_THROW_ON_ERROR),
                'ip_address' => '127.0.0.1',
                'user_agent' => 'Call Force AI demo seeder',
                'created_at' => now()->subDays($index % 30),
                'updated_at' => now()->subDays($index % 30),
            ];
        }

        foreach (array_chunk($logs, 100) as $chunk) {
            DB::table('audit_logs')->insert($chunk);
        }
    }
}
