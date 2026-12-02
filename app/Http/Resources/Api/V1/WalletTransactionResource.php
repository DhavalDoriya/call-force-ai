<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class WalletTransactionResource extends JsonResource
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
            'type' => $this->type,
            'credits_delta' => $this->credits_delta,
            'balance_before' => $this->balance_before,
            'balance_after' => $this->balance_after,
            'payment_id' => $this->payment_id,
            'call_id' => $this->call_id,
            'financial_adjustment_id' => $this->financial_adjustment_id,
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
