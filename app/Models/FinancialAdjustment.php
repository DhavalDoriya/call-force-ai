<?php

namespace App\Models;

use Database\Factories\FinancialAdjustmentFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FinancialAdjustment extends Model
{
    /** @use HasFactory<FinancialAdjustmentFactory> */
    use HasFactory, HasUuids;

    protected $fillable = [
        'organization_id', 'created_by', 'target_type', 'target_id', 'adjustment_type',
        'currency', 'credits_delta', 'revenue_delta_minor', 'cost_delta_minor',
        'reason', 'idempotency_key', 'request_hash', 'reverses_adjustment_id',
    ];

    protected function casts(): array
    {
        return [
            'credits_delta' => 'integer',
            'revenue_delta_minor' => 'integer',
            'cost_delta_minor' => 'integer',
        ];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
