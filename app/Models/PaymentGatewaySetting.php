<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class PaymentGatewaySetting extends Model
{
    use HasUuids;

    protected $fillable = ['provider', 'environment', 'secret_key', 'webhook_secret', 'publishable_key', 'key_last_four', 'is_active', 'updated_by'];

    protected $hidden = ['secret_key', 'webhook_secret'];

    protected function casts(): array
    {
        return [
            'secret_key' => 'encrypted',
            'webhook_secret' => 'encrypted',
            'is_active' => 'boolean',
        ];
    }
}
