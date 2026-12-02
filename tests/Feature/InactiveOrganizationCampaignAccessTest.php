<?php

namespace Tests\Feature;

use App\Models\Agent;
use App\Models\Campaign;
use App\Models\CampaignContact;
use App\Models\Organization;
use App\Models\OrganizationUser;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class InactiveOrganizationCampaignAccessTest extends TestCase
{
    use RefreshDatabase;

    public function test_inactive_organization_user_cannot_read_or_control_campaigns_with_existing_session(): void
    {
        $user = User::factory()->create(['account_type' => 'organization']);
        $organization = Organization::factory()->create();
        $agent = Agent::factory()->create(['organization_id' => $organization->id]);
        OrganizationUser::query()->create([
            'organization_id' => $organization->id,
            'user_id' => $user->id,
            'role' => 'admin',
            'status' => 'active',
        ]);
        $campaign = Campaign::factory()->create([
            'organization_id' => $organization->id,
            'agent_id' => $agent->id,
            'created_by' => $user->id,
            'name' => 'Existing campaign',
            'status' => 'running',
        ]);
        CampaignContact::query()->create([
            'campaign_id' => $campaign->id,
            'organization_id' => $organization->id,
            'phone_e164' => '+14155550101',
        ]);
        $user->update(['status' => 'inactive']);
        $this->actingAs($user);

        $this->getJson('/api/v1/auth/me')->assertForbidden()->assertJsonPath('code', 'account_inactive');
        $this->getJson('/api/v1/organization/campaigns')->assertForbidden();
        $this->getJson('/api/v1/organization/campaigns/'.$campaign->id)->assertForbidden();
        $this->postJson('/api/v1/organization/campaigns/'.$campaign->id.'/stop')->assertForbidden();
        $this->assertSame('running', DB::table('campaigns')->where('id', $campaign->id)->value('status'));
    }
}
