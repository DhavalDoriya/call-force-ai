<?php

namespace App\Models;

use Database\Factories\AgentFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Agent extends Model
{
    /** @use HasFactory<AgentFactory> */
    use HasFactory, HasUuids, SoftDeletes;

    protected $fillable = [
        'organization_id', 'code', 'name', 'phone_e164', 'voice_provider', 'voice_id', 'voice_name',
        'languages', 'call_direction', 'call_type', 'status', 'caller_memory_enabled',
        'call_transfer_enabled', 'transfer_phone_e164', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'languages' => 'array',
            'caller_memory_enabled' => 'boolean',
            'call_transfer_enabled' => 'boolean',
        ];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function campaigns(): HasMany
    {
        return $this->hasMany(Campaign::class);
    }
}
