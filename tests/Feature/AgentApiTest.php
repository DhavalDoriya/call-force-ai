<?php

namespace Tests\Feature;

use App\Models\Agent;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AgentApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_support_can_create_an_agent_and_filter_by_organization_and_status(): void
    {
        $support = User::factory()->create(['role' => 'support']);
        $organization = Organization::factory()->create();

        $this->actingAs($support)->postJson('/api/v1/admin/agents', [
            'organization_id' => $organization->id,
            'code' => 'AGENT-NEW',
            'name' => 'Support Demo Agent',
            'call_direction' => 'outbound',
            'call_type' => 'web',
            'status' => 'active',
        ])->assertCreated()
            ->assertJsonPath('data.organization_id', $organization->id)
            ->assertJsonPath('data.organization.name', $organization->name);

        Agent::factory()->create([
            'organization_id' => Organization::factory()->create()->id,
            'status' => 'inactive',
        ]);

        $this->actingAs($support)->getJson('/api/v1/admin/agents?organization_id='.$organization->id.'&status=active')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Support Demo Agent');
    }

    public function test_finance_cannot_create_or_modify_agents(): void
    {
        $finance = User::factory()->create(['role' => 'finance']);
        $organization = Organization::factory()->create();

        $this->actingAs($finance)->postJson('/api/v1/admin/agents', [
            'organization_id' => $organization->id,
            'code' => 'AGENT-NEW',
            'name' => 'Finance Agent',
            'call_direction' => 'outbound',
            'call_type' => 'web',
        ])->assertForbidden();
    }
}
