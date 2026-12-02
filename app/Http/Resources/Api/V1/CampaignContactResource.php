<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CampaignContactResource extends JsonResource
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
            'phone_e164' => $this->phone_e164,
            'name' => $this->name,
            'context' => $this->context,
            'custom_data' => $this->custom_data ?? [],
            'status' => $this->status,
            'attempts' => $this->attempts,
            'duration_seconds' => $this->total_duration_seconds,
            'last_failure_reason' => $this->last_failure_reason,
            'last_attempt_at' => $this->last_attempt_at?->toISOString(),
            'completed_at' => $this->completed_at?->toISOString(),
        ];
    }
}
