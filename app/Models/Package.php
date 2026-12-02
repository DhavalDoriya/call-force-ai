<?php

namespace App\Models;

use Database\Factories\PackageFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Package extends Model
{
    /** @use HasFactory<PackageFactory> */
    use HasFactory, HasUuids, SoftDeletes;

    protected $fillable = ['code', 'name', 'description', 'price_minor', 'currency', 'credits', 'validity_days', 'status', 'sort_order'];

    protected function casts(): array
    {
        return [
            'price_minor' => 'integer',
            'credits' => 'integer',
            'validity_days' => 'integer',
            'sort_order' => 'integer',
        ];
    }
}
