<?php

namespace App\Http\Resources\Api\V1;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class CampaignResource extends JsonResource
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
            'agent_id' => $this->agent_id,
            'organization' => $this->whenLoaded('organization', fn (): array => [
                'id' => $this->organization->id,
                'name' => $this->organization->name,
            ]),
            'agent' => $this->whenLoaded('agent', fn (): array => [
                'id' => $this->agent->id,
                'name' => $this->agent->name,
            ]),
            'name' => $this->name,
            'description' => $this->description,
            'status' => $this->status,
            'outbound_number' => $this->outbound_number_snapshot,
            'contact_count' => $this->contact_count,
            'completed_contacts_count' => $this->when(isset($this->completed_contacts_count), fn (): int => (int) $this->completed_contacts_count),
            'remaining_contacts_count' => $this->when(isset($this->remaining_contacts_count), fn (): int => (int) $this->remaining_contacts_count),
            'active_contacts_count' => $this->when(isset($this->active_contacts_count), fn (): int => (int) $this->active_contacts_count),
            'failed_contacts_count' => $this->when(isset($this->failed_contacts_count), fn (): int => (int) $this->failed_contacts_count),
            'import_summary' => $this->import_summary,
            'started_at' => $this->started_at?->toISOString(),
            'paused_at' => $this->paused_at?->toISOString(),
            'stopped_at' => $this->stopped_at?->toISOString(),
            'completed_at' => $this->completed_at?->toISOString(),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
