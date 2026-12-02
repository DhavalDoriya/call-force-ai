<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PaymentResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'package_id' => $this->package_id,
            'package_name' => $this->package_name,
            'organization' => $this->whenLoaded('organization', fn (): array => [
                'id' => $this->organization->id,
                'name' => $this->organization->name,
            ]),
            'amount_minor' => $this->amount_minor,
            'currency' => $this->currency,
            'credits' => $this->credits,
            'provider' => $this->provider,
            'status' => $this->status,
            'paid_at' => $this->paid_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
