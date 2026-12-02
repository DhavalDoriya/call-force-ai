<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class WalletResource extends JsonResource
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
            'balance_credits' => $this->balance_credits,
            'credits_purchased' => $this->credits_purchased,
            'credits_used' => $this->credits_used,
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
