<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OrganizationApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_support_can_create_and_filter_organizations(): void
    {
        $support = User::factory()->create(['role' => 'support']);

        $this->actingAs($support)->postJson('/api/v1/admin/organizations', [
            'code' => 'ORG-NEW',
            'slug' => 'new-company',
            'name' => 'New Company',
            'email' => 'admin@new-company.test',
            'phone' => '+14155550100',
            'sms_enabled' => true,
        ])->assertCreated()
            ->assertJsonPath('data.name', 'New Company')
            ->assertJsonPath('data.features.sms_enabled', true);

        Organization::factory()->create(['name' => 'Other Company', 'sms_enabled' => false]);

        $this->actingAs($support)->getJson('/api/v1/admin/organizations?sms_enabled=1&per_page=1')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'New Company');
    }

    public function test_finance_can_read_but_cannot_create_organizations(): void
    {
        $finance = User::factory()->create(['role' => 'finance']);
        Organization::factory()->create();

        $this->actingAs($finance)->getJson('/api/v1/admin/organizations')->assertOk();

        $this->actingAs($finance)->postJson('/api/v1/admin/organizations', [
            'code' => 'ORG-NEW',
            'slug' => 'new-company',
            'name' => 'New Company',
            'email' => 'admin@new-company.test',
            'phone' => '+14155550100',
        ])->assertForbidden();
    }

    public function test_organization_csv_export_escapes_spreadsheet_formulas(): void
    {
        $support = User::factory()->create(['role' => 'support']);
        Organization::factory()->create(['name' => '=HYPERLINK("https://example.test")']);

        $response = $this->actingAs($support)->get('/api/v1/admin/organizations/export');

        $response->assertOk();
        $this->assertStringContainsString("'=HYPERLINK", $response->streamedContent());
    }

    public function test_organization_export_applies_the_list_filters(): void
    {
        $support = User::factory()->create(['role' => 'support']);
        Organization::factory()->create([
            'name' => 'Enabled Company',
            'status' => 'active',
            'sms_enabled' => true,
            'created_at' => '2026-11-15 10:00:00',
        ]);
        Organization::factory()->create([
            'name' => 'Disabled Company',
            'status' => 'inactive',
            'sms_enabled' => false,
            'created_at' => '2026-11-15 10:00:00',
        ]);

        $response = $this->actingAs($support)->get('/api/v1/admin/organizations/export?status=active&sms_enabled=1&created_from=2026-11-01&created_to=2026-11-30');

        $response->assertOk();
        $this->assertStringContainsString('Enabled Company', $response->streamedContent());
        $this->assertStringNotContainsString('Disabled Company', $response->streamedContent());
    }
}
