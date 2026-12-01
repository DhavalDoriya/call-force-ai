<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class UserPersistenceTest extends TestCase
{
    use RefreshDatabase;

    public function test_users_have_uuid_keys_and_can_be_soft_deleted_and_restored(): void
    {
        $user = User::factory()->create();

        $this->assertTrue(Str::isUuid($user->id));

        $user->delete();

        $this->assertSoftDeleted($user);
        $this->assertNull(User::find($user->id));

        $user->restore();

        $this->assertNotNull(User::find($user->id));
    }

    public function test_api_health_endpoint_returns_ok(): void
    {
        $this->getJson('/api/health')->assertOk()->assertExactJson(['status' => 'ok']);
    }
}
