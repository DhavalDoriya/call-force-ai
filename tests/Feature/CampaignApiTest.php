<?php

namespace Tests\Feature;

use App\Models\Agent;
use App\Models\Campaign;
use App\Models\Organization;
use App\Models\OrganizationPhoneNumber;
use App\Models\OrganizationUser;
use App\Models\User;
use App\Models\Wallet;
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
}
