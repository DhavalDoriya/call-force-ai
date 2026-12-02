<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\UpdatePaymentGatewaySettingRequest;
use App\Http\Resources\Api\V1\PaymentGatewaySettingResource;
use App\Models\PaymentGatewaySetting;
use Illuminate\Http\JsonResponse;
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
}
