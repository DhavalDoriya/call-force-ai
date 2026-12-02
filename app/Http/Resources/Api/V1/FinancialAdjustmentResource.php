<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FinancialAdjustmentResource extends JsonResource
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
            'organization' => $this->whenLoaded('organization', fn (): array => [
                'id' => $this->organization->id,
                'name' => $this->organization->name,
            ]),
            'created_by' => $this->created_by,
            'target_type' => $this->target_type,
            'target_id' => $this->target_id,
            'adjustment_type' => $this->adjustment_type,
            'reverses_adjustment_id' => $this->reverses_adjustment_id,
            'currency' => $this->currency,
            'credits_delta' => $this->credits_delta,
            'revenue_delta_minor' => $this->revenue_delta_minor,
            'cost_delta_minor' => $this->cost_delta_minor,
            'profit_delta_minor' => $this->revenue_delta_minor - $this->cost_delta_minor,
            'reason' => $this->reason,
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
