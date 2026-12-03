<?php

namespace Tests\Feature;

use App\Models\Organization;
use App\Models\OrganizationUser;
use App\Models\Package;
use App\Models\Payment;
use App\Models\PaymentGatewaySetting;
use App\Models\User;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class PaymentApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_checkout_uses_gateway_and_duplicate_webhook_credits_once(): void
    {
        Http::preventStrayRequests();
        Http::fake([
            'https://api.stripe.com/v1/checkout/sessions' => Http::response([
                'id' => 'cs_test_123',
                'url' => 'https://checkout.stripe.test/session/cs_test_123',
            ]),
        ]);
        config()->set('services.stripe.secret', 'sk_test_demo');
        config()->set('services.stripe.webhook_secret', 'whsec_environment');
        PaymentGatewaySetting::query()->create(['provider' => 'stripe', 'environment' => 'test', 'is_active' => true, 'webhook_secret' => 'whsec_demo']);

        $user = User::factory()->create(['account_type' => 'organization', 'role' => 'organization_admin']);
        $organization = Organization::factory()->create();
        OrganizationUser::query()->create([
            'organization_id' => $organization->id,
            'user_id' => $user->id,
            'role' => 'admin',
            'status' => 'active',
        ]);
        $package = Package::query()->create([
            'code' => 'PKG-STARTER',
            'name' => 'Starter',
            'price_minor' => 10000,
            'currency' => 'INR',
            'credits' => 25,
            'status' => 'active',
        ]);

        $checkoutResponse = $this->actingAs($user)->postJson('/api/v1/organization/checkout-sessions', [
            'organization_id' => $organization->id,
            'package_id' => $package->id,
            'idempotency_key' => 'checkout-request-123',
        ]);

        $checkoutResponse->assertCreated()
            ->assertJsonPath('data.checkout_url', 'https://checkout.stripe.test/session/cs_test_123');
        $payment = Payment::query()->firstOrFail();
        $this->assertSame('cs_test_123', $payment->provider_session_id);

        $timestamp = (string) now()->timestamp;
        $payload = json_encode([
            'id' => 'evt_test_123',
            'type' => 'checkout.session.completed',
            'data' => ['object' => [
                'id' => 'cs_test_123',
                'payment_intent' => 'pi_test_123',
                'payment_status' => 'paid',
                'amount_total' => 10000,
                'currency' => 'inr',
                'metadata' => [
                    'payment_id' => $payment->id,
                    'organization_id' => $organization->id,
                    'package_id' => $package->id,
                ],
            ]],
        ], JSON_THROW_ON_ERROR);
        $signature = 't='.$timestamp.',v1='.hash_hmac('sha256', $timestamp.'.'.$payload, 'whsec_demo');

        $this->callWebhook($payload, $signature)->assertOk()->assertJsonPath('data.status', 'credited');
        $this->callWebhook($payload, $signature)->assertOk()->assertJsonPath('data.status', 'duplicate');

        $this->assertDatabaseHas('payments', ['id' => $payment->id, 'status' => 'paid']);
        $this->assertDatabaseHas('wallets', ['organization_id' => $organization->id, 'balance_credits' => 25]);
        $this->assertSame(1, WalletTransaction::query()->where('payment_id', $payment->id)->count());
    }

    public function test_invalid_webhook_signature_does_not_credit_wallet(): void
    {
        PaymentGatewaySetting::query()->create(['provider' => 'stripe', 'environment' => 'test', 'is_active' => true, 'webhook_secret' => 'whsec_demo']);
        $this->callWebhook('{"id":"evt_invalid","type":"checkout.session.completed","data":{"object":{}}}', 't='.now()->timestamp.',v1=invalid')
            ->assertBadRequest();

        $this->assertSame(0, Wallet::query()->count());
        $this->assertSame(0, WalletTransaction::query()->count());
    }

    public function test_expired_checkout_refresh_does_not_overwrite_a_concurrent_paid_webhook(): void
    {
        $user = User::factory()->create(['account_type' => 'organization']);
        $organization = Organization::factory()->create();
        OrganizationUser::query()->create([
            'organization_id' => $organization->id,
            'user_id' => $user->id,
            'role' => 'owner',
            'status' => 'active',
        ]);
        $payment = Payment::query()->create([
            'organization_id' => $organization->id,
            'provider' => 'stripe',
            'provider_session_id' => 'cs_test_refresh_race',
            'idempotency_key' => 'refresh-race',
            'status' => 'pending',
            'package_name' => 'Starter',
            'amount_minor' => 10000,
            'currency' => 'INR',
            'credits' => 25,
        ]);
        config()->set('services.stripe.secret', 'sk_test_demo');
        Http::fake([
            'api.stripe.com/v1/checkout/sessions/*' => function () use ($payment, $organization) {
                $payment->update(['status' => 'paid']);

                return Http::response([
                    'id' => 'cs_test_refresh_race',
                    'status' => 'expired',
                    'payment_status' => 'unpaid',
                    'amount_total' => 10000,
                    'currency' => 'inr',
                    'payment_intent' => null,
                    'metadata' => [
                        'payment_id' => $payment->id,
                        'organization_id' => $organization->id,
                    ],
                ]);
            },
        ]);

        $this->actingAs($user)->postJson('/api/v1/organization/payments/'.$payment->id.'/refresh')
            ->assertOk()
            ->assertJsonPath('data.status', 'paid');
        $this->assertDatabaseHas('payments', ['id' => $payment->id, 'status' => 'paid']);
    }

    public function test_refreshing_a_paid_checkout_credits_the_wallet_once(): void
    {
        $user = User::factory()->create(['account_type' => 'organization']);
        $organization = Organization::factory()->create();
        OrganizationUser::query()->create([
            'organization_id' => $organization->id,
            'user_id' => $user->id,
            'role' => 'owner',
            'status' => 'active',
        ]);
        $payment = Payment::query()->create([
            'organization_id' => $organization->id,
            'provider' => 'stripe',
            'provider_session_id' => 'cs_test_refresh_paid',
            'idempotency_key' => 'refresh-paid',
            'status' => 'pending',
            'package_name' => 'Starter',
            'amount_minor' => 10000,
            'currency' => 'INR',
            'credits' => 25,
        ]);
        config()->set('services.stripe.secret', 'sk_test_demo');
        Http::fake([
            'api.stripe.com/v1/checkout/sessions/*' => Http::response([
                'id' => 'cs_test_refresh_paid',
                'status' => 'complete',
                'payment_status' => 'paid',
                'amount_total' => 10000,
                'currency' => 'inr',
                'payment_intent' => 'pi_test_refresh_paid',
                'metadata' => [
                    'payment_id' => $payment->id,
                    'organization_id' => $organization->id,
                ],
            ]),
        ]);

        $this->actingAs($user)->postJson('/api/v1/organization/payments/'.$payment->id.'/refresh')
            ->assertOk()
            ->assertJsonPath('data.status', 'paid');
        $this->postJson('/api/v1/organization/payments/'.$payment->id.'/refresh')
            ->assertOk()
            ->assertJsonPath('data.status', 'paid');

        $this->assertDatabaseHas('wallets', ['organization_id' => $organization->id, 'balance_credits' => 25]);
        $this->assertSame(1, WalletTransaction::query()->where('payment_id', $payment->id)->count());
        Http::assertSentCount(1);
    }

    public function test_super_admin_can_configure_provider_without_exposing_secrets(): void
    {
        $admin = User::factory()->create([
            'role' => 'super_admin',
            'two_factor_confirmed_at' => now(),
            'two_factor_secret' => 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
        ]);

        $response = $this->actingAs($admin)->patchJson('/api/v1/admin/payment-gateway', [
            'provider' => 'stripe',
            'environment' => 'test',
            'secret_key' => 'sk_test_sensitive_key',
            'webhook_secret' => 'whsec_sensitive_key',
            'publishable_key' => 'pk_test_public',
            'is_active' => true,
        ]);

        $response->assertOk()
            ->assertJsonPath('data.provider', 'stripe')
            ->assertJsonPath('data.key_last_four', '_key')
            ->assertJsonPath('data.has_secret_key', true)
            ->assertJsonMissing(['secret_key' => 'sk_test_sensitive_key']);

        $setting = PaymentGatewaySetting::query()->firstOrFail();
        $this->assertSame('sk_test_sensitive_key', $setting->secret_key);
        $this->assertNotSame('sk_test_sensitive_key', DB::table('payment_gateway_settings')->value('secret_key'));
    }

    private function callWebhook(string $payload, string $signature): TestResponse
    {
        return $this->call(
            'POST',
            '/api/v1/webhooks/stripe',
            [],
            [],
            [],
            ['CONTENT_TYPE' => 'application/json', 'HTTP_STRIPE_SIGNATURE' => $signature],
            $payload,
        );
    }
}
