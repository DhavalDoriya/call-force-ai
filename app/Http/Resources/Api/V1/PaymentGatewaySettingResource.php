<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaymentGatewaySettingResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'provider' => $this->provider,
            'environment' => $this->environment,
            'publishable_key' => $this->publishable_key,
            'key_last_four' => $this->key_last_four,
            'is_active' => $this->is_active,
            'has_secret_key' => is_string($this->resource->getRawOriginal('secret_key')) && $this->resource->getRawOriginal('secret_key') !== '',
            'has_webhook_secret' => is_string($this->resource->getRawOriginal('webhook_secret')) && $this->resource->getRawOriginal('webhook_secret') !== '',
        ];
    }
}
