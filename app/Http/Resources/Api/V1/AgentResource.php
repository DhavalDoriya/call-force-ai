<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class AgentResource extends JsonResource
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
            'organization_id' => $this->organization_id,
            'organization' => $this->whenLoaded('organization', fn (): array => [
                'id' => $this->organization->id,
                'name' => $this->organization->name,
            ]),
            'code' => $this->code,
            'name' => $this->name,
            'phone_e164' => $this->phone_e164,
            'voice' => [
                'provider' => $this->voice_provider,
                'id' => $this->voice_id,
                'name' => $this->voice_name,
            ],
            'languages' => $this->languages ?? [],
            'call_direction' => $this->call_direction,
            'call_type' => $this->call_type,
            'status' => $this->status,
            'caller_memory_enabled' => $this->caller_memory_enabled,
            'call_transfer_enabled' => $this->call_transfer_enabled,
            'transfer_phone_e164' => $this->transfer_phone_e164,
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
