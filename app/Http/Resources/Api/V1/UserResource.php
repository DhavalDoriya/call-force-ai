<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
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
            'name' => $this->name,
            'email' => $this->email,
            'account_type' => $this->account_type,
            'status' => $this->status,
            'role' => $this->role,
            'organizations' => $this->account_type === 'organization'
                ? $this->organizations()->wherePivot('status', 'active')->orderBy('organizations.name')->get(['organizations.id', 'organizations.name'])
                    ->map(static fn ($organization): array => [
                        'id' => $organization->id,
                        'name' => $organization->name,
                        'role' => $organization->pivot->role,
                    ])->values()
                : [],
        ];
    }
}
