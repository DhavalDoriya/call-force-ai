<?php

namespace Tests\Feature;

use App\Models\Agent;
use App\Models\Call;
use App\Models\CallLedgerEntry;
use App\Models\Campaign;
use App\Models\CampaignContact;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class CampaignLeaseRecoveryTest extends TestCase
{
    use RefreshDatabase;

    public function test_expired_call_lease_fails_stuck_work_and_releases_campaign_resources(): void
    {
        $user = User::factory()->create();
        $organization = Organization::factory()->create();
        $agent = Agent::factory()->create(['organization_id' => $organization->id]);
        $campaign = Campaign::factory()->create([
            'organization_id' => $organization->id,
            'agent_id' => $agent->id,
            'created_by' => $user->id,
            'name' => 'Lease recovery campaign',
            'status' => 'running',
        ]);
        $contact = CampaignContact::query()->create([
            'campaign_id' => $campaign->id,
            'organization_id' => $organization->id,
            'phone_e164' => '+14155550102',
            'status' => 'dialing',
            'attempts' => 1,
        ]);
        $pendingContact = CampaignContact::query()->create([
            'campaign_id' => $campaign->id,
            'organization_id' => $organization->id,
            'phone_e164' => '+14155550103',
            'status' => 'pending',
        ]);
        $call = Call::query()->create([
            'organization_id' => $organization->id,
            'agent_id' => $agent->id,
            'campaign_id' => $campaign->id,
            'campaign_contact_id' => $contact->id,
            'attempt_number' => 1,
            'direction' => 'outbound',
            'status' => 'dialing',
            'started_at' => now()->subMinutes(11),
        ]);
        DB::table('agent_campaign_locks')->insert([
            'agent_id' => $agent->id,
            'campaign_id' => $campaign->id,
            'organization_id' => $organization->id,
            'locked_at' => now()->subMinutes(11),
        ]);
        DB::table('active_campaign_numbers')->insert([
            'id' => (string) str()->uuid(),
            'organization_id' => $organization->id,
            'campaign_id' => $campaign->id,
            'contact_id' => $contact->id,
            'phone_e164' => $contact->phone_e164,
            'created_at' => now()->subMinutes(11),
            'updated_at' => now()->subMinutes(11),
        ]);
        DB::table('organization_call_slots')->insert([
            'id' => (string) str()->uuid(),
            'organization_id' => $organization->id,
            'slot_number' => 1,
            'call_id' => $call->id,
            'acquired_at' => now()->subMinutes(11),
            'lease_expires_at' => now()->subMinute(),
            'created_at' => now()->subMinutes(11),
            'updated_at' => now()->subMinutes(11),
        ]);

        $this->artisan('campaigns:recover-expired-call-slots')
            ->expectsOutput('Recovered 1 expired campaign call slot(s).')
            ->assertSuccessful();

        $this->assertDatabaseHas('calls', ['id' => $call->id, 'status' => 'failed']);
        $this->assertDatabaseHas('call_ledger_entries', [
            'call_id' => $call->id,
            'revenue_minor' => 0,
            'cost_minor' => 0,
        ]);
        $this->assertDatabaseHas('campaign_contacts', ['id' => $contact->id, 'status' => 'failed']);
        $this->assertDatabaseHas('campaign_contacts', ['id' => $pendingContact->id, 'status' => 'failed']);
        $this->assertDatabaseHas('campaigns', ['id' => $campaign->id, 'status' => 'failed']);
        $this->assertDatabaseHas('organization_call_slots', ['call_id' => null, 'lease_expires_at' => null]);
        $this->assertDatabaseMissing('agent_campaign_locks', ['campaign_id' => $campaign->id]);
        $this->assertDatabaseMissing('active_campaign_numbers', ['campaign_id' => $campaign->id]);
        $this->assertSame(1, CallLedgerEntry::query()->where('call_id', $call->id)->count());
    }
}
