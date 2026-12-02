<?php

namespace Tests\Feature;

use App\Models\Agent;
use App\Models\Call;
use App\Models\Campaign;
use App\Models\CampaignContact;
use App\Models\Organization;
use App\Models\Package;
use App\Models\Payment;
use App\Models\PaymentGatewaySetting;
use App\Models\User;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use App\Services\CampaignExecutionService;
use App\Services\CampaignStartService;
use App\Services\DialerOutcome;
use App\Services\FakeDialer;
use App\Services\PaymentService;
use Closure;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use RuntimeException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Tests\TestCase;

class MySqlConcurrencyTest extends TestCase
{
    use DatabaseMigrations;

    /** @var array<int, string> */
    private array $concurrentWorkerErrors = [];

    protected function setUp(): void
    {
        parent::setUp();

        if (DB::connection()->getDriverName() !== 'mysql') {
            $this->markTestSkipped('Run this test with the MySQL 8 test configuration.');
        }
    }

    public function test_parallel_workers_cannot_reserve_the_same_organization_phone(): void
    {
        if (! function_exists('pcntl_fork') || ! function_exists('stream_socket_pair')) {
            $this->markTestSkipped('This test requires pcntl and Unix socket-pair support.');
        }

        $user = User::factory()->create();
        $organization = Organization::factory()->create(['status' => 'active']);
        $campaigns = [];
        $contacts = [];

        for ($index = 0; $index < 2; $index++) {
            $campaign = Campaign::query()->create([
                'organization_id' => $organization->id,
                'agent_id' => Agent::factory()->create(['organization_id' => $organization->id])->id,
                'created_by' => $user->id,
                'name' => 'Concurrent campaign '.$index,
                'status' => 'running',
                'outbound_number_snapshot' => '+14155550000',
            ]);
            $contact = CampaignContact::query()->create([
                'campaign_id' => $campaign->id,
                'organization_id' => $organization->id,
                'phone_e164' => '+14155552671',
            ]);
            $campaigns[] = $campaign;
            $contacts[] = $contact;
        }

        $rows = [];
        for ($index = 0; $index < 2; $index++) {
            $rows[] = [
                'id' => (string) Str::uuid(),
                'organization_id' => $organization->id,
                'campaign_id' => $campaigns[$index]->id,
                'contact_id' => $contacts[$index]->id,
                'phone_e164' => '+14155552671',
                'created_at' => now(),
                'updated_at' => now(),
            ];
        }

        $results = $this->insertConcurrently('active_campaign_numbers', $rows);
        $this->assertSame(1, count(array_filter($results)));
        $this->assertSame(1, DB::table('active_campaign_numbers')->where('organization_id', $organization->id)->count());
    }

    public function test_unique_campaign_and_webhook_constraints_reject_conflicting_rows(): void
    {
        if (! function_exists('pcntl_fork') || ! function_exists('stream_socket_pair')) {
            $this->markTestSkipped('This test requires pcntl and Unix socket-pair support.');
        }

        $user = User::factory()->create();
        $organization = Organization::factory()->create();
        $agent = Agent::factory()->create(['organization_id' => $organization->id, 'call_direction' => 'outbound', 'status' => 'active']);
        $campaigns = [];
        for ($index = 0; $index < 2; $index++) {
            $campaigns[] = Campaign::query()->create([
                'organization_id' => $organization->id,
                'agent_id' => $agent->id,
                'created_by' => $user->id,
                'name' => 'Agent lock campaign '.$index,
                'status' => 'queued',
            ]);
        }

        $agentLockResults = $this->insertConcurrently('agent_campaign_locks', array_map(
            fn (Campaign $campaign): array => [
                'agent_id' => $agent->id,
                'campaign_id' => $campaign->id,
                'organization_id' => $organization->id,
                'locked_at' => now(),
            ],
            $campaigns,
        ));
        $this->assertSame(1, count(array_filter($agentLockResults)));

        $slotRows = array_map(static fn (): array => [
            'id' => (string) Str::uuid(),
            'organization_id' => $organization->id,
            'slot_number' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ], range(1, 2));
        $slotResults = $this->insertConcurrently('organization_call_slots', $slotRows);
        $this->assertSame(1, count(array_filter($slotResults)));

        $webhookRows = array_map(static fn (): array => [
            'id' => (string) Str::uuid(),
            'provider' => 'stripe',
            'event_id' => 'evt_concurrent_same',
            'event_type' => 'checkout.session.completed',
            'status' => 'received',
            'attempts' => 1,
            'created_at' => now(),
            'updated_at' => now(),
        ], range(1, 2));
        $webhookResults = $this->insertConcurrently('webhook_events', $webhookRows);
        $this->assertSame(1, count(array_filter($webhookResults)));
    }

    public function test_parallel_campaign_start_services_reserve_an_agent_once(): void
    {
        if (! function_exists('pcntl_fork') || ! function_exists('stream_socket_pair')) {
            $this->markTestSkipped('This test requires pcntl and Unix socket-pair support.');
        }

        Queue::fake();
        $user = User::factory()->create();
        $organization = Organization::factory()->create(['status' => 'active']);
        Wallet::query()->create(['organization_id' => $organization->id, 'balance_credits' => 10]);
        $agent = Agent::factory()->create(['organization_id' => $organization->id, 'call_direction' => 'outbound', 'status' => 'active']);
        $campaigns = [];

        foreach (['+14155552681', '+14155552682'] as $index => $phone) {
            $campaign = Campaign::factory()->create([
                'organization_id' => $organization->id,
                'agent_id' => $agent->id,
                'created_by' => $user->id,
                'name' => 'Concurrent start '.$index,
                'status' => 'draft',
            ]);
            CampaignContact::query()->create([
                'campaign_id' => $campaign->id,
                'organization_id' => $organization->id,
                'phone_e164' => $phone,
            ]);
            $campaigns[] = $campaign;
        }

        $results = $this->runConcurrently(array_map(
            fn (Campaign $campaign): Closure => function () use ($campaign): bool {
                try {
                    app(CampaignStartService::class)->start($campaign);

                    return true;
                } catch (HttpExceptionInterface) {
                    return false;
                }
            },
            $campaigns,
        ));

        $this->assertSame([], $this->concurrentWorkerErrors);
        $this->assertSame(1, count(array_filter($results)));
        $this->assertSame(1, DB::table('agent_campaign_locks')->where('agent_id', $agent->id)->count());
        $this->assertSame(1, Campaign::query()->whereIn('id', array_map(fn (Campaign $campaign): string => $campaign->id, $campaigns))->where('status', 'queued')->count());
        $this->assertSame(1, DB::table('active_campaign_numbers')->whereIn('campaign_id', array_map(fn (Campaign $campaign): string => $campaign->id, $campaigns))->count());
    }

    public function test_parallel_webhook_service_calls_credit_a_payment_once(): void
    {
        if (! function_exists('pcntl_fork') || ! function_exists('stream_socket_pair')) {
            $this->markTestSkipped('This test requires pcntl and Unix socket-pair support.');
        }

        $organization = Organization::factory()->create();
        $package = Package::query()->create([
            'code' => 'MYSQL-TEST',
            'name' => 'MySQL Test Credits',
            'price_minor' => 2500,
            'currency' => 'INR',
            'credits' => 15,
            'status' => 'active',
        ]);
        PaymentGatewaySetting::query()->create([
            'provider' => 'stripe',
            'environment' => 'test',
            'webhook_secret' => 'whsec_mysql_concurrency',
            'is_active' => true,
        ]);
        $payment = Payment::query()->create([
            'organization_id' => $organization->id,
            'package_id' => $package->id,
            'provider' => 'stripe',
            'provider_session_id' => 'cs_mysql_concurrency',
            'idempotency_key' => 'mysql-concurrent-payment',
            'status' => 'pending',
            'package_name' => $package->name,
            'amount_minor' => $package->price_minor,
            'currency' => $package->currency,
            'credits' => $package->credits,
        ]);
        $timestamp = (string) now()->timestamp;
        $payload = json_encode([
            'id' => 'evt_mysql_concurrency',
            'type' => 'checkout.session.completed',
            'data' => ['object' => [
                'id' => $payment->provider_session_id,
                'payment_intent' => 'pi_mysql_concurrency',
                'payment_status' => 'paid',
                'amount_total' => $payment->amount_minor,
                'currency' => strtolower($payment->currency),
                'metadata' => [
                    'payment_id' => $payment->id,
                    'organization_id' => $organization->id,
                    'package_id' => $package->id,
                ],
            ]],
        ], JSON_THROW_ON_ERROR);
        $signature = 't='.$timestamp.',v1='.hash_hmac('sha256', $timestamp.'.'.$payload, 'whsec_mysql_concurrency');

        $results = $this->runConcurrently([
            fn (): bool => app(PaymentService::class)->processWebhook('stripe', $payload, $signature)['status'] !== '',
            fn (): bool => app(PaymentService::class)->processWebhook('stripe', $payload, $signature)['status'] !== '',
        ]);

        $this->assertSame([], $this->concurrentWorkerErrors);
        $this->assertCount(2, $results);
        $this->assertSame(1, WalletTransaction::query()->where('payment_id', $payment->id)->count());
        $this->assertDatabaseHas('wallets', ['organization_id' => $organization->id, 'balance_credits' => 15]);
        $this->assertDatabaseHas('payments', ['id' => $payment->id, 'status' => 'paid']);
    }

    public function test_parallel_campaign_workers_never_exceed_organization_call_slots(): void
    {
        if (! function_exists('pcntl_fork') || ! function_exists('stream_socket_pair')) {
            $this->markTestSkipped('This test requires pcntl and Unix socket-pair support.');
        }

        Queue::fake();
        $user = User::factory()->create();
        $organization = Organization::factory()->create(['max_concurrent_calls' => 1, 'status' => 'active']);
        $agent = Agent::factory()->create(['organization_id' => $organization->id, 'call_direction' => 'outbound', 'status' => 'active']);
        $campaign = Campaign::factory()->create([
            'organization_id' => $organization->id,
            'agent_id' => $agent->id,
            'created_by' => $user->id,
            'name' => 'Parallel slot test',
            'status' => 'running',
        ]);
        $contacts = collect(['+14155552691', '+14155552692'])->map(fn (string $phone): CampaignContact => CampaignContact::query()->create([
            'campaign_id' => $campaign->id,
            'organization_id' => $organization->id,
            'phone_e164' => $phone,
        ]));
        DB::table('agent_campaign_locks')->insert([
            'agent_id' => $agent->id,
            'campaign_id' => $campaign->id,
            'organization_id' => $organization->id,
            'locked_at' => now(),
        ]);
        foreach ($contacts as $contact) {
            DB::table('active_campaign_numbers')->insert([
                'id' => (string) Str::uuid(),
                'organization_id' => $organization->id,
                'campaign_id' => $campaign->id,
                'contact_id' => $contact->id,
                'phone_e164' => $contact->phone_e164,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
        Wallet::query()->create(['organization_id' => $organization->id, 'balance_credits' => 10]);
        $organizationId = $organization->id;
        $maximumConcurrentCalls = $organization->max_concurrent_calls;
        $assertCallSlotLimit = function () use ($organizationId, $maximumConcurrentCalls): void {
            $activeSlots = DB::table('organization_call_slots')
                ->where('organization_id', $organizationId)->whereNotNull('call_id')->count();

            if ($activeSlots > $maximumConcurrentCalls) {
                throw new RuntimeException('The campaign service exceeded the organization call-slot limit.');
            }
        };
        $this->app->instance(FakeDialer::class, new FakeDialer([new DialerOutcome('ended', 30)], 250, $assertCallSlotLimit));
        $workers = $contacts->map(fn (CampaignContact $contact): Closure => fn () => app(CampaignExecutionService::class)->process($contact->id, 1))->all();

        $this->runConcurrently($workers);
        $this->assertSame([], $this->concurrentWorkerErrors);
        foreach ($contacts as $contact) {
            $pendingContact = CampaignContact::query()->findOrFail($contact->id);
            if ($pendingContact->status === 'pending') {
                app(CampaignExecutionService::class)->process($pendingContact->id, $pendingContact->attempts + 1);
            }
        }

        $this->assertSame(2, Call::query()->where('campaign_id', $campaign->id)->count());
        $this->assertSame(0, DB::table('organization_call_slots')->whereNotNull('call_id')->count());
    }

    /**
     * @param  array<int, array<string, mixed>>  $rows
     * @return array<int, bool>
     */
    private function insertConcurrently(string $table, array $rows): array
    {
        return $this->runConcurrently(array_map(
            fn (array $row): Closure => function () use ($table, $row): bool {
                try {
                    DB::table($table)->insert($row);

                    return true;
                } catch (\Throwable) {
                    return false;
                }
            },
            $rows,
        ));
    }

    /**
     * @param  array<int, Closure(): mixed>  $callbacks
     * @return array<int, bool>
     */
    private function runConcurrently(array $callbacks, ?Closure $observe = null): array
    {
        $this->concurrentWorkerErrors = [];
        $workers = [];
        foreach ($callbacks as $callback) {
            $pair = stream_socket_pair(STREAM_PF_UNIX, STREAM_SOCK_STREAM, 0);
            if ($pair === false) {
                throw new RuntimeException('Unable to create a worker synchronization socket.');
            }

            $pid = pcntl_fork();
            if ($pid === -1) {
                throw new RuntimeException('Unable to fork a MySQL concurrency worker.');
            }

            if ($pid === 0) {
                fclose($pair[0]);
                DB::purge();
                fgets($pair[1]);
                try {
                    fwrite($pair[1], $callback() ? "1\n" : "0\n");
                } catch (\Throwable $exception) {
                    fwrite($pair[1], 'E:'.base64_encode($exception::class.': '.$exception->getMessage())."\n");
                }
                fclose($pair[1]);
                exit(0);
            }

            fclose($pair[1]);
            stream_set_timeout($pair[0], 10);
            $workers[] = ['pid' => $pid, 'socket' => $pair[0]];
        }

        foreach ($workers as $worker) {
            fwrite($worker['socket'], "go\n");
        }

        $unfinishedWorkers = array_column($workers, 'pid');
        $deadline = microtime(true) + 15;
        while ($unfinishedWorkers !== [] && microtime(true) < $deadline) {
            foreach ($unfinishedWorkers as $index => $pid) {
                $result = pcntl_waitpid($pid, $status, WNOHANG);
                if ($result === $pid || $result === -1) {
                    unset($unfinishedWorkers[$index]);
                }
            }
            if ($unfinishedWorkers !== [] && $observe !== null) {
                $observe();
            }
            usleep(1000);
        }

        foreach ($unfinishedWorkers as $pid) {
            posix_kill($pid, SIGKILL);
            pcntl_waitpid($pid, $status);
        }

        $results = [];
        foreach ($workers as $worker) {
            $result = trim((string) fgets($worker['socket']));
            if (str_starts_with($result, 'E:')) {
                $this->concurrentWorkerErrors[] = (string) base64_decode(substr($result, 2), true);
            }
            $results[] = $result === '1';
            fclose($worker['socket']);
        }

        return $results;
    }
}
