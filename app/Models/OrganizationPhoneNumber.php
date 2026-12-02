<?php

namespace App\Models;

use Database\Factories\OrganizationPhoneNumberFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OrganizationPhoneNumber extends Model
{
    /** @use HasFactory<OrganizationPhoneNumberFactory> */
    use HasFactory, HasUuids;

    protected $fillable = ['organization_id', 'phone_e164', 'label', 'direction', 'status', 'is_default', 'verified_at'];

    protected function casts(): array
    {
        return ['is_default' => 'boolean', 'verified_at' => 'datetime'];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }
}
