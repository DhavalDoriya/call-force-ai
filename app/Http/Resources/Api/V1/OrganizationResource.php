<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OrganizationResource extends JsonResource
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
            'code' => $this->code,
            'slug' => $this->slug,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            'status' => $this->status,
            'features' => [
                'sms_enabled' => $this->sms_enabled,
                'call_transfer_enabled' => $this->call_transfer_enabled,
                'caller_memory_enabled' => $this->caller_memory_enabled,
            ],
            'currency' => $this->currency,
            'max_concurrent_calls' => $this->max_concurrent_calls,
            'agents_count' => $this->whenCounted('agents'),
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
