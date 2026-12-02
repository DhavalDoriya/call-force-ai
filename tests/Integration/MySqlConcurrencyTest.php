<?php

namespace Tests\Feature;

use App\Models\Agent;
use App\Models\Campaign;
use App\Models\CampaignContact;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use RuntimeException;
use Tests\TestCase;

class MySqlConcurrencyTest extends TestCase
{
    use DatabaseMigrations;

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
        $organization = Organization::factory()->create();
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

    public function test_parallel_campaign_starts_webhooks_and_call_slots_respect_unique_constraints(): void
    {
        if (! function_exists('pcntl_fork') || ! function_exists('stream_socket_pair')) {
            $this->markTestSkipped('This test requires pcntl and Unix socket-pair support.');
        }

        $user = User::factory()->create();
        $organization = Organization::factory()->create();
        $agent = Agent::factory()->create(['organization_id' => $organization->id]);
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

    /** @param array<int, array<string, mixed>> $rows
     * @return array<int, bool>
     */
    private function insertConcurrently(string $table, array $rows): array
    {
        $workers = [];
        foreach ($rows as $row) {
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
                    DB::table($table)->insert($row);
                    fwrite($pair[1], "1\n");
                } catch (\Throwable) {
                    fwrite($pair[1], "0\n");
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

        $results = [];
        foreach ($workers as $worker) {
            $result = trim((string) fgets($worker['socket']));
            $results[] = $result === '1';
            fclose($worker['socket']);
            pcntl_waitpid($worker['pid'], $status);
        }

        return $results;
    }
}
