<?php

namespace App\Models;

use Database\Factories\CallLedgerEntryFactory;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CallLedgerEntry extends Model
{
    /** @use HasFactory<CallLedgerEntryFactory> */
    use HasFactory, HasUuids;

    protected $fillable = ['call_id', 'organization_id', 'agent_id', 'currency', 'revenue_minor', 'cost_minor', 'profit_minor', 'credits_charged', 'revenue_rate_minor', 'cost_per_minute_minor'];
}
