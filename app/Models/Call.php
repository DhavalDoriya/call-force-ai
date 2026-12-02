<?php

namespace App\Models;

use Database\Factories\CallFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Call extends Model
{
    /** @use HasFactory<CallFactory> */
    use HasFactory, HasUuids;

    protected $fillable = ['organization_id', 'agent_id', 'campaign_id', 'campaign_contact_id', 'attempt_number', 'direction', 'status', 'from_phone_e164', 'to_phone_e164', 'duration_seconds', 'credits_charged', 'revenue_rate_minor', 'cost_per_minute_minor', 'started_at', 'ended_at', 'failure_reason'];

    protected function casts(): array
    {
        return ['started_at' => 'datetime', 'ended_at' => 'datetime'];
    }
}
