<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\UpdatePaymentGatewaySettingRequest;
use App\Http\Resources\Api\V1\PaymentGatewaySettingResource;
use App\Models\PaymentGatewaySetting;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Factory as HttpFactory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class PaymentGatewaySettingController extends Controller
{
    public function show(): JsonResponse
    {
        $setting = PaymentGatewaySetting::query()->where('is_active', true)->first();

        return response()->json(['data' => $setting === null ? null : new PaymentGatewaySettingResource($setting)]);
    }

    public function update(UpdatePaymentGatewaySettingRequest $request): JsonResponse
    {
        $values = $request->validated();

        $setting = DB::transaction(function () use ($request, $values): PaymentGatewaySetting {
            if ($values['is_active']) {
                PaymentGatewaySetting::query()->where('is_active', true)->update(['is_active' => false]);
            }

            $setting = PaymentGatewaySetting::query()->firstOrNew(['provider' => $values['provider']]);
            $setting->fill([
                'provider' => $values['provider'],
                'environment' => $values['environment'],
                'publishable_key' => $values['publishable_key'] ?? $setting->publishable_key,
                'is_active' => $values['is_active'],
                'updated_by' => $request->user()->id,
            ]);

            if (filled($values['secret_key'] ?? null)) {
                $setting->secret_key = $values['secret_key'];
                $setting->key_last_four = substr($values['secret_key'], -4);
            }

            if (filled($values['webhook_secret'] ?? null)) {
                $setting->webhook_secret = $values['webhook_secret'];
            }

            $setting->save();

            return $setting;
        });

        return response()->json(['data' => new PaymentGatewaySettingResource($setting)]);
    }

    public function test(Request $request, HttpFactory $http): JsonResponse
    {
        $values = $request->validate([
            'provider' => ['required', 'in:stripe'],
            'secret_key' => ['nullable', 'string', 'max:500'],
        ]);
        $setting = PaymentGatewaySetting::query()->where('provider', $values['provider'])->first();
        $secretKey = filled($values['secret_key'] ?? null)
            ? $values['secret_key']
            : ($setting?->secret_key ?: config('services.stripe.secret'));

        if (! is_string($secretKey) || $secretKey === '') {
            return response()->json(['message' => 'Enter a Stripe secret key or save one before testing the connection.'], 422);
        }

        try {
            $response = $http
                ->baseUrl('https://api.stripe.com/v1')
                ->withToken($secretKey)
                ->connectTimeout(5)
                ->timeout(10)
                ->get('/account');
        } catch (ConnectionException) {
            return response()->json(['message' => 'Could not connect to Stripe. Check the network and try again.'], 422);
        }

        if ($response->failed()) {
            return response()->json(['message' => 'Stripe rejected the connection. Check the secret key and try again.'], 422);
        }

        $account = $response->json();
        $accountName = is_array($account)
            ? ($account['business_profile']['name'] ?? $account['settings']['dashboard']['display_name'] ?? null)
            : null;

        return response()->json(['data' => [
            'message' => 'Stripe connection successful.',
            'account_name' => is_string($accountName) ? $accountName : null,
        ]]);
    }
}
