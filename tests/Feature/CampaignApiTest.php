<?php

namespace Tests\Feature;

use App\Models\Agent;
use App\Models\Call;
use App\Models\CallLedgerEntry;
use App\Models\Campaign;
use App\Models\CampaignContact;
use App\Models\Organization;
use App\Models\OrganizationPhoneNumber;
use App\Models\OrganizationUser;
use App\Models\User;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use App\Services\CampaignExecutionService;
use App\Services\DialerOutcome;
use App\Services\FakeDialer;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class CampaignApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_campaign_contacts_can_be_imported_with_row_level_rejections(): void
    {
        Storage::fake('local');
        [$user, $organization, $campaign] = $this->campaignFixture();
        $file = UploadedFile::fake()->createWithContent('contacts.csv', "phone,name,city\n+14155552671,Ada,San Francisco\ninvalid,Bob,Oakland\n+14155552671,Duplicate,San Jose\n");

        $this->actingAs($user)->post('/api/v1/organization/campaigns/'.$campaign->id.'/contacts/import', ['file' => $file])
            ->assertOk()
            ->assertJsonPath('data.accepted_count', 1)
            ->assertJsonPath('data.rejected_count', 2);

        $this->assertDatabaseHas('campaign_contacts', [
            'campaign_id' => $campaign->id,
            'organization_id' => $organization->id,
            'phone_e164' => '+14155552671',
        ]);
        $this->assertSame(1, $campaign->fresh()->contact_count);
    }

    public function test_start_reserves_agent_and_contact_numbers(): void
    {
        [$user, $organization, $campaign] = $this->campaignFixture();
        $campaign->contacts()->create(['organization_id' => $organization->id, 'phone_e164' => '+14155552671']);
        Wallet::query()->create(['organization_id' => $organization->id, 'balance_credits' => 10]);
        Queue::fake();

        $this->actingAs($user)->postJson('/api/v1/organization/campaigns/'.$campaign->id.'/start')
            ->assertOk()->assertJsonPath('data.status', 'queued');
        $this->assertDatabaseHas('campaigns', ['id' => $campaign->id, 'status' => 'queued']);
        $this->assertDatabaseHas('agent_campaign_locks', ['agent_id' => $campaign->agent_id, 'campaign_id' => $campaign->id]);
        $this->assertDatabaseHas('active_campaign_numbers', ['campaign_id' => $campaign->id, 'phone_e164' => '+14155552671']);
        $this->assertSame(1, DB::table('active_campaign_numbers')->where('campaign_id', $campaign->id)->count());
    }

    public function test_pause_resume_and_stop_follow_campaign_transitions_and_release_resources(): void
    {
        [$user, $organization, $campaign] = $this->campaignFixture();
        $campaign->contacts()->create(['organization_id' => $organization->id, 'phone_e164' => '+14155552671']);
        Wallet::query()->create(['organization_id' => $organization->id, 'balance_credits' => 10]);
        Queue::fake();
        $this->actingAs($user)->postJson('/api/v1/organization/campaigns/'.$campaign->id.'/start')->assertOk();

        $this->postJson('/api/v1/organization/campaigns/'.$campaign->id.'/pause')
            ->assertOk()->assertJsonPath('data.status', 'paused');
        $this->assertDatabaseHas('agent_campaign_locks', ['campaign_id' => $campaign->id]);
        $this->assertDatabaseHas('active_campaign_numbers', ['campaign_id' => $campaign->id]);

        $this->postJson('/api/v1/organization/campaigns/'.$campaign->id.'/resume')
            ->assertOk()->assertJsonPath('data.status', 'running');
        $this->postJson('/api/v1/organization/campaigns/'.$campaign->id.'/stop')
            ->assertOk()->assertJsonPath('data.status', 'stopped');
        $this->postJson('/api/v1/organization/campaigns/'.$campaign->id.'/stop')->assertOk();

        $this->assertDatabaseHas('campaign_contacts', ['campaign_id' => $campaign->id, 'status' => 'cancelled']);
        $this->assertDatabaseMissing('agent_campaign_locks', ['campaign_id' => $campaign->id]);
        $this->assertDatabaseMissing('active_campaign_numbers', ['campaign_id' => $campaign->id]);
    }

    public function test_pausing_and_stopping_campaigns_cancel_in_flight_calls_consistently(): void
    {
        [$user, $organization, $pauseCampaign] = $this->campaignFixture();
        $pauseCampaign->update(['status' => 'running']);
        $pauseContact = $pauseCampaign->contacts()->create([
            'organization_id' => $organization->id,
            'phone_e164' => '+14155552671',
            'status' => 'in_progress',
            'attempts' => 1,
        ]);
        $pauseCall = $this->createInFlightCall($pauseCampaign, $pauseContact);

        $this->actingAs($user)->postJson('/api/v1/organization/campaigns/'.$pauseCampaign->id.'/pause')
            ->assertOk()
            ->assertJsonPath('data.status', 'paused');
        $this->assertDatabaseHas('calls', ['id' => $pauseCall->id, 'status' => 'cancelled']);
        $this->assertDatabaseHas('campaign_contacts', ['id' => $pauseContact->id, 'status' => 'pending']);
        $this->assertDatabaseHas('call_ledger_entries', ['call_id' => $pauseCall->id, 'credits_charged' => 0]);

        [$stopUser, $stopOrganization, $stopCampaign] = $this->campaignFixture();
        $stopCampaign->update(['status' => 'running']);
        $stopContact = $stopCampaign->contacts()->create([
            'organization_id' => $stopOrganization->id,
            'phone_e164' => '+14155552672',
            'status' => 'in_progress',
            'attempts' => 1,
        ]);
        $stopCall = $this->createInFlightCall($stopCampaign, $stopContact);

        $this->actingAs($stopUser)->postJson('/api/v1/organization/campaigns/'.$stopCampaign->id.'/stop')
            ->assertOk()
            ->assertJsonPath('data.status', 'stopped');
        $this->assertDatabaseHas('calls', ['id' => $stopCall->id, 'status' => 'cancelled']);
        $this->assertDatabaseHas('campaign_contacts', ['id' => $stopContact->id, 'status' => 'cancelled']);
        $this->assertDatabaseHas('call_ledger_entries', ['call_id' => $stopCall->id, 'credits_charged' => 0]);
    }

    public function test_campaigns_are_not_visible_to_members_of_another_organization(): void
    {
        [$user, , $campaign] = $this->campaignFixture();
        $otherUser = User::factory()->create(['account_type' => 'organization']);
        $otherOrganization = Organization::factory()->create();
        OrganizationUser::query()->create([
            'organization_id' => $otherOrganization->id,
            'user_id' => $otherUser->id,
            'role' => 'admin',
            'status' => 'active',
        ]);

        $this->actingAs($otherUser)->getJson('/api/v1/organization/campaigns/'.$campaign->id)->assertNotFound();
        $this->actingAs($user)->getJson('/api/v1/organization/campaigns/'.$campaign->id)->assertOk();
    }

    public function test_campaign_contacts_support_search_status_and_pagination_filters(): void
    {
        [$user, $organization, $campaign] = $this->campaignFixture();
        $campaign->contacts()->create([
            'organization_id' => $organization->id,
            'phone_e164' => '+14155552671',
            'name' => 'Jordan Turner',
            'status' => 'ended',
            'attempts' => 1,
            'total_duration_seconds' => 42,
        ]);
        $campaign->contacts()->create([
            'organization_id' => $organization->id,
            'phone_e164' => '+14155552672',
            'name' => 'Avery Adler',
            'status' => 'pending',
        ]);
        $campaign->contacts()->create([
            'organization_id' => $organization->id,
            'phone_e164' => '+14155552673',
            'name' => 'Jordan Smith',
            'status' => 'pending',
        ]);

        $this->actingAs($user)
            ->getJson('/api/v1/organization/campaigns/'.$campaign->id.'/contacts?search=Jordan&status=pending&per_page=1&sort_by=duration_seconds')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.name', 'Jordan Smith');

        $this->getJson('/api/v1/organization/campaigns/'.$campaign->id.'/contacts?search=52671')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.phone_e164', '+14155552671');

        $this->getJson('/api/v1/organization/campaigns/'.$campaign->id.'/contacts?status=unknown')
            ->assertUnprocessable();
    }

    public function test_campaign_progress_includes_activity_from_persisted_call_attempts(): void
    {
        [$user, $organization, $campaign] = $this->campaignFixture();
        $startedAt = now()->subMinutes(2)->startOfSecond();
        $callStartedAt = $startedAt->copy()->addSeconds(10);
        $endedAt = now()->subMinute()->startOfSecond();
        $campaign->update(['status' => 'completed', 'started_at' => $startedAt]);
        $contact = $campaign->contacts()->create([
            'organization_id' => $organization->id,
            'phone_e164' => '+14155552671',
            'name' => 'Jordan Turner',
            'status' => 'ended',
            'attempts' => 1,
            'last_attempt_at' => $callStartedAt,
            'completed_at' => $endedAt,
        ]);
        $call = Call::query()->create([
            'organization_id' => $organization->id,
            'agent_id' => $campaign->agent_id,
            'campaign_id' => $campaign->id,
            'campaign_contact_id' => $contact->id,
            'attempt_number' => 1,
            'direction' => 'outbound',
            'status' => 'ended',
            'from_phone_e164' => '+14155550000',
            'to_phone_e164' => $contact->phone_e164,
            'started_at' => $callStartedAt,
            'ended_at' => $endedAt,
        ]);

        $this->actingAs($user)
            ->getJson('/api/v1/organization/campaigns/'.$campaign->id.'/progress')
            ->assertOk()
            ->assertJsonPath('data.total', 1)
            ->assertJsonPath('data.by_status.ended', 1)
            ->assertJsonPath('data.active_contacts', [])
            ->assertJsonPath('data.recent_activity.0.id', $call->id.':outcome')
            ->assertJsonPath('data.recent_activity.0.type', 'outcome_recorded')
            ->assertJsonPath('data.recent_activity.0.outcome', 'ended')
            ->assertJsonPath('data.recent_activity.1.id', $call->id.':started')
            ->assertJsonPath('data.recent_activity.2.type', 'campaign_started');
    }

    public function test_fake_dialer_bills_answered_attempt_once_and_completes_campaign(): void
    {
        [$user, $organization, $campaign] = $this->campaignFixture();
        $contact = $campaign->contacts()->create(['organization_id' => $organization->id, 'phone_e164' => '+14155552671']);
        $wallet = Wallet::query()->create(['organization_id' => $organization->id, 'balance_credits' => 5]);
        Queue::fake();
        $this->actingAs($user)->postJson('/api/v1/organization/campaigns/'.$campaign->id.'/start')->assertOk();

        $execution = new CampaignExecutionService(new FakeDialer([new DialerOutcome('ended', 75)]));
        $execution->process($contact->id, 1);
        $execution->process($contact->id, 1);

        $call = Call::query()->where('campaign_contact_id', $contact->id)->firstOrFail();
        $this->assertSame('ended', $call->status);
        $this->assertDatabaseHas('call_ledger_entries', ['call_id' => $call->id, 'revenue_minor' => 1000, 'cost_minor' => 500]);
        $this->assertSame(1, CallLedgerEntry::query()->where('call_id', $call->id)->count());
        $this->assertSame(4, $wallet->fresh()->balance_credits);
        $this->assertSame(1, WalletTransaction::query()->where('call_id', $call->id)->count());
        $this->assertDatabaseHas('campaigns', ['id' => $campaign->id, 'status' => 'completed']);
    }

    public function test_campaign_worker_retries_only_unanswered_contacts_within_attempt_limit(): void
    {
        [$user, $organization, $campaign] = $this->campaignFixture();
        $contact = $campaign->contacts()->create(['organization_id' => $organization->id, 'phone_e164' => '+14155552671']);
        Wallet::query()->create(['organization_id' => $organization->id, 'balance_credits' => 5]);
        Queue::fake();
        $this->actingAs($user)->postJson('/api/v1/organization/campaigns/'.$campaign->id.'/start')->assertOk();

        $execution = new CampaignExecutionService(new FakeDialer([
            new DialerOutcome('unanswered', 0),
            new DialerOutcome('ended', 30),
        ]));
        $execution->process($contact->id, 1);
        $this->assertDatabaseHas('campaign_contacts', ['id' => $contact->id, 'status' => 'pending', 'attempts' => 1]);
        $execution->process($contact->id, 2);

        $this->assertSame(2, Call::query()->where('campaign_contact_id', $contact->id)->count());
        $this->assertDatabaseHas('campaign_contacts', ['id' => $contact->id, 'status' => 'ended', 'attempts' => 2]);
        $this->assertDatabaseHas('call_ledger_entries', ['revenue_minor' => 0, 'credits_charged' => 0]);
    }

    public function test_insufficient_credits_pause_campaign_without_negative_balance(): void
    {
        [$user, $organization, $campaign] = $this->campaignFixture();
        $firstContact = $campaign->contacts()->create(['organization_id' => $organization->id, 'phone_e164' => '+14155552671']);
        $secondContact = $campaign->contacts()->create(['organization_id' => $organization->id, 'phone_e164' => '+14155552672']);
        $wallet = Wallet::query()->create(['organization_id' => $organization->id, 'balance_credits' => 1]);
        Queue::fake();
        $this->actingAs($user)->postJson('/api/v1/organization/campaigns/'.$campaign->id.'/start')->assertOk();

        $execution = new CampaignExecutionService(new FakeDialer([
            new DialerOutcome('ended', 30),
            new DialerOutcome('ended', 30),
        ]));
        $execution->process($firstContact->id, 1);
        $execution->process($secondContact->id, 1);

        $this->assertSame(0, $wallet->fresh()->balance_credits);
        $this->assertDatabaseHas('campaigns', ['id' => $campaign->id, 'status' => 'paused']);
        $failedCall = Call::query()->where('campaign_contact_id', $secondContact->id)->firstOrFail();
        $this->assertSame('failed', $failedCall->status);
        $this->assertSame('Insufficient wallet credits.', $failedCall->failure_reason);
        $this->assertDatabaseHas('call_ledger_entries', ['call_id' => $failedCall->id, 'revenue_minor' => 0, 'cost_minor' => 0]);
    }

    /** @return array{User, Organization, Campaign} */
    private function campaignFixture(): array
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
            'name' => 'Spring outreach',
            'outbound_number_snapshot' => $number->phone_e164,
        ]);

        return [$user, $organization, $campaign];
    }

    private function createInFlightCall(Campaign $campaign, CampaignContact $contact): Call
    {
        return Call::query()->create([
            'organization_id' => $campaign->organization_id,
            'agent_id' => $campaign->agent_id,
            'campaign_id' => $campaign->id,
            'campaign_contact_id' => $contact->id,
            'attempt_number' => 1,
            'direction' => 'outbound',
            'status' => 'in_progress',
            'started_at' => now()->subMinute(),
        ]);
    }
}
