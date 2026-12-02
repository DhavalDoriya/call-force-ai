<?php

namespace App\Models;

use Database\Factories\CampaignContactFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CampaignContact extends Model
{
    /** @use HasFactory<CampaignContactFactory> */
    use HasFactory, HasUuids;

    protected $fillable = ['campaign_id', 'organization_id', 'phone_e164', 'name', 'context', 'custom_data', 'status', 'attempts', 'total_duration_seconds', 'last_failure_reason', 'last_attempt_at', 'completed_at'];

    protected function casts(): array
    {
        return ['custom_data' => 'array', 'last_attempt_at' => 'datetime', 'completed_at' => 'datetime'];
    }
}
