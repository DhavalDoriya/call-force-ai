<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FinanceCallResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'entry_id' => $this->entry_id,
            'call_id' => $this->call_id,
            'organization' => [
                'id' => $this->organization_id,
                'name' => $this->organization_name,
            ],
            'agent' => [
                'id' => $this->agent_id,
                'name' => $this->agent_name,
            ],
            'status' => $this->status,
            'currency' => $this->currency,
            'revenue_minor' => (int) $this->revenue_minor,
            'cost_minor' => (int) $this->cost_minor,
            'profit_minor' => (int) $this->profit_minor,
            'credits_charged' => (int) $this->credits_charged,
            'duration_seconds' => (int) $this->duration_seconds,
            'minutes' => round(((int) $this->duration_seconds) / 60, 2),
            'revenue_rate_minor' => (int) $this->revenue_rate_minor,
            'cost_per_minute_minor' => (int) $this->cost_per_minute_minor,
            'occurred_at' => $this->occurred_at,
        ];
    }
}
