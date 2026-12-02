<?php

namespace App\Models;

use Database\Factories\WalletTransactionFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class WalletTransaction extends Model
{
    /** @use HasFactory<WalletTransactionFactory> */
    use HasFactory, HasUuids;

    protected $fillable = ['wallet_id', 'organization_id', 'payment_id', 'call_id', 'financial_adjustment_id', 'type', 'credits_delta', 'balance_before', 'balance_after', 'idempotency_key', 'created_by'];
}
