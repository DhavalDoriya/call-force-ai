<?php

namespace App\Models;

use Database\Factories\CampaignFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Campaign extends Model
{
    /** @use HasFactory<CampaignFactory> */
    use HasFactory, HasUuids, SoftDeletes;

    protected $fillable = ['organization_id', 'agent_id', 'outbound_number_id', 'created_by', 'name', 'description', 'status', 'outbound_number_snapshot', 'source_filename', 'import_summary', 'contact_count', 'max_attempts', 'retry_delay_seconds', 'started_at', 'paused_at', 'stopped_at', 'completed_at'];

    protected function casts(): array
    {
        return ['import_summary' => 'array', 'started_at' => 'datetime', 'paused_at' => 'datetime', 'stopped_at' => 'datetime', 'completed_at' => 'datetime'];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function agent(): BelongsTo
    {
        return $this->belongsTo(Agent::class);
    }

    public function contacts(): HasMany
    {
        return $this->hasMany(CampaignContact::class);
    }
}
