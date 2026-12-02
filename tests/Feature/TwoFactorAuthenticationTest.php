<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\TwoFactorAuthenticationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class TwoFactorAuthenticationTest extends TestCase
{
    use RefreshDatabase;

    public function test_totp_setup_enforces_super_admin_2fa_and_returns_recovery_codes_once(): void
    {
        $admin = User::factory()->create(['role' => 'super_admin']);
        $this->actingAs($admin)->getJson('/api/v1/admin/dashboard/summary')
            ->assertForbidden()->assertJsonPath('code', 'two_factor_setup_required');

        $setup = $this->postJson('/api/v1/admin/two-factor/setup')->assertOk();
        $secret = $setup->json('data.secret');
        $this->assertStringStartsWith('otpauth://totp/', $setup->json('data.otpauth_uri'));

        $this->postJson('/api/v1/admin/two-factor/confirm', ['code' => $this->totp($secret)])
            ->assertOk()->assertJsonPath('data.enabled', true)->assertJsonCount(10, 'data.recovery_codes');

        $this->assertSame($secret, $admin->fresh()->two_factor_secret);
        $this->assertNotSame($secret, (string) DB::table('users')->where('id', $admin->id)->value('two_factor_secret'));
        $this->assertNotSame($setup->json('data.recovery_codes.0'), $admin->fresh()->two_factor_recovery_codes[0]);
        $this->actingAs($admin->fresh())->getJson('/api/v1/admin/dashboard/summary')->assertOk();
    }

    public function test_super_admin_can_skip_totp_setup_for_the_current_session(): void
    {
        $admin = User::factory()->create(['role' => 'super_admin']);
        $this->actingAs($admin)->withHeader('Origin', 'http://localhost')
            ->postJson('/api/v1/admin/two-factor/setup')->assertOk();

        $this->postJson('/api/v1/admin/two-factor/skip-setup')
            ->assertOk()->assertJsonPath('data.setup_skipped', true);
        $this->assertNull($admin->fresh()->two_factor_secret);

        $this->getJson('/api/v1/admin/two-factor')->assertOk()
            ->assertJsonPath('data.enabled', false)
            ->assertJsonPath('data.setup_skipped', true);
        $this->getJson('/api/v1/admin/dashboard/summary')->assertOk();

        $this->postJson('/api/v1/auth/logout')->assertOk();
        $this->postJson('/api/v1/auth/login', ['email' => $admin->email, 'password' => 'password'])
            ->assertOk()->assertJsonPath('data.id', $admin->id);
        $this->getJson('/api/v1/admin/two-factor')->assertOk()
            ->assertJsonPath('data.setup_skipped', false);
        $this->getJson('/api/v1/admin/dashboard/summary')->assertForbidden()
            ->assertJsonPath('code', 'two_factor_setup_required');
    }

    public function test_super_admin_login_requires_code_and_accepts_recovery_code_once(): void
    {
        $admin = User::factory()->create(['role' => 'super_admin']);
        $recoveryCode = 'ABCDEF1234567890ABCD';
        $admin->forceFill([
            'two_factor_secret' => 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
            'two_factor_recovery_codes' => [Hash::make($recoveryCode)],
            'two_factor_confirmed_at' => now(),
        ])->save();

        $this->withHeader('Origin', 'http://localhost')->postJson('/api/v1/auth/login', ['email' => $admin->email, 'password' => 'password'])
            ->assertOk()->assertJsonPath('data.two_factor_required', true);
        $this->getJson('/api/v1/auth/me')->assertUnauthorized();

        $this->withHeader('Origin', 'http://localhost')->postJson('/api/v1/auth/two-factor/verify', ['recovery_code' => $recoveryCode])
            ->assertOk()->assertJsonPath('data.id', $admin->id);
        $this->assertSame([], $admin->fresh()->two_factor_recovery_codes);
        $this->withHeader('Origin', 'http://localhost')->postJson('/api/v1/auth/two-factor/verify', ['recovery_code' => $recoveryCode])
            ->assertUnprocessable();
    }

    public function test_totp_service_matches_rfc_6238_six_digit_vector(): void
    {
        $service = app(TwoFactorAuthenticationService::class);

        $this->assertTrue($service->verifyCode('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', '287082', 59));
        $this->assertFalse($service->verifyCode('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', '287083', 59));
    }

    private function totp(string $secret): string
    {
        $alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
        $buffer = 0;
        $bits = 0;
        $key = '';
        foreach (str_split($secret) as $character) {
            $buffer = ($buffer << 5) | strpos($alphabet, $character);
            $bits += 5;
            if ($bits >= 8) {
                $bits -= 8;
                $key .= chr(($buffer >> $bits) & 0xFF);
                $buffer &= (1 << $bits) - 1;
            }
        }

        $counter = intdiv(time(), 30);
        $hash = hash_hmac('sha1', pack('N2', intdiv($counter, 0x100000000), $counter % 0x100000000), $key, true);
        $offset = ord($hash[19]) & 0x0F;
        $binary = ((ord($hash[$offset]) & 0x7F) << 24)
            | ((ord($hash[$offset + 1]) & 0xFF) << 16)
            | ((ord($hash[$offset + 2]) & 0xFF) << 8)
            | (ord($hash[$offset + 3]) & 0xFF);

        return str_pad((string) ($binary % 1000000), 6, '0', STR_PAD_LEFT);
    }
}
