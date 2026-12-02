<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_active_user_can_sign_in_and_read_their_safe_identity(): void
    {
        $user = User::factory()->create([
            'email' => 'support@example.test',
            'password' => 'secret-password',
            'role' => 'support',
        ]);

        $this->withHeader('Origin', 'http://localhost')->postJson('/api/v1/auth/login', [
            'email' => 'support@example.test',
            'password' => 'secret-password',
        ])->assertOk()
            ->assertJsonPath('data.id', $user->id)
            ->assertJsonPath('data.role', 'support')
            ->assertJsonMissingPath('data.password');

        $this->withHeader('Origin', 'http://localhost')->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.email', 'support@example.test');
    }

    public function test_inactive_user_cannot_sign_in_and_identity_requires_authentication(): void
    {
        User::factory()->create([
            'email' => 'inactive@example.test',
            'password' => 'secret-password',
            'status' => 'inactive',
        ]);

        $this->withHeader('Origin', 'http://localhost')->postJson('/api/v1/auth/login', [
            'email' => 'inactive@example.test',
            'password' => 'secret-password',
        ])->assertUnprocessable();

        auth()->logout();

        $this->withHeader('Origin', 'http://localhost')->getJson('/api/v1/auth/me')->assertUnauthorized();
    }
}
