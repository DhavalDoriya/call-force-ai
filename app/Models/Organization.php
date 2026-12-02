<?php

namespace App\Models;

use Database\Factories\OrganizationFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Organization extends Model
{
    /** @use HasFactory<OrganizationFactory> */
    use HasFactory, HasUuids, SoftDeletes;

    protected $fillable = [
        'code', 'slug', 'name', 'email', 'phone', 'status', 'sms_enabled',
        'call_transfer_enabled', 'caller_memory_enabled', 'currency', 'max_concurrent_calls', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'sms_enabled' => 'boolean',
            'call_transfer_enabled' => 'boolean',
            'caller_memory_enabled' => 'boolean',
        ];
    }

    public function agents(): HasMany
    {
        return $this->hasMany(Agent::class);
    }

    public function phoneNumbers(): HasMany
    {
        return $this->hasMany(OrganizationPhoneNumber::class);
    }

    public function wallet(): HasOne
    {
        return $this->hasOne(Wallet::class);
    }

    public function users(): HasMany
    {
        return $this->hasMany(OrganizationUser::class);
    }

    public function campaigns(): HasMany
    {
        return $this->hasMany(Campaign::class);
    }
}
