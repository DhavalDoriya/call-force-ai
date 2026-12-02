<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class WebhookEvent extends Model
{
    use HasUuids;

    protected $fillable = ['provider', 'event_id', 'event_type', 'status', 'payment_id', 'attempts', 'processed_at', 'failure_reason'];

    protected function casts(): array
    {
        return ['processed_at' => 'datetime'];
    }
}
