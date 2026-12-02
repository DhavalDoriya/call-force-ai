<?php

namespace App\Services;

use App\Models\CallLedgerEntry;
use App\Models\FinancialAdjustment;
use App\Models\Payment;
use App\Models\User;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;

class FinancialAdjustmentService
{
    /**
     * @param  array{target_type: string, target_id: string, adjustment_type: string, credits_delta?: int, revenue_delta_minor?: int, cost_delta_minor?: int, reason: string, idempotency_key: string}  $input
     */
    public function create(array $input, User $actor): FinancialAdjustment
    {
        $requestHash = hash('sha256', json_encode($input, JSON_THROW_ON_ERROR));
        $existing = FinancialAdjustment::query()->where('idempotency_key', $input['idempotency_key'])->first();

        if ($existing !== null) {
            abort_unless(hash_equals($existing->request_hash, $requestHash), 409, 'This idempotency key was used for a different adjustment.');

            return $existing;
        }

        try {
            return DB::transaction(function () use ($input, $actor, $requestHash): FinancialAdjustment {
                $targetType = $input['target_type'];
                $targetId = $input['target_id'];
                $reversesAdjustmentId = null;
                $creditsDelta = (int) ($input['credits_delta'] ?? 0);
                $revenueDelta = (int) ($input['revenue_delta_minor'] ?? 0);
                $costDelta = (int) ($input['cost_delta_minor'] ?? 0);
                $adjustmentType = $input['adjustment_type'];
                $currency = 'INR';
                $organizationId = '';
                $walletId = null;

                if ($targetType === 'call_ledger_entry') {
                    $ledgerEntry = CallLedgerEntry::query()->whereKey($targetId)->lockForUpdate()->firstOrFail();
                    $organizationId = $ledgerEntry->organization_id;
                    $currency = $ledgerEntry->currency;
                    if ($creditsDelta !== 0) {
                        $walletId = Wallet::query()->where('organization_id', $organizationId)->value('id');
                    }
                } elseif ($targetType === 'wallet') {
                    $wallet = Wallet::query()->whereKey($targetId)->lockForUpdate()->firstOrFail();
                    $organizationId = $wallet->organization_id;
                    $walletId = $wallet->id;
                    $currency = $wallet->organization()->value('currency') ?? 'INR';
                } elseif ($targetType === 'payment') {
                    $payment = Payment::query()->whereKey($targetId)->lockForUpdate()->firstOrFail();
                    abort_unless($payment->status === 'paid', 409, 'Only paid payments can be reversed.');
                    abort_if(FinancialAdjustment::query()->where('target_type', 'payment')->where('target_id', $payment->id)
                        ->where('adjustment_type', 'reversal')->exists(), 409, 'This payment already has a reversal.');
                    $organizationId = $payment->organization_id;
                    $currency = $payment->currency;
                    $creditsDelta = -$payment->credits;
                    $walletId = Wallet::query()->where('organization_id', $organizationId)->value('id');
                } else {
                    $original = FinancialAdjustment::query()->whereKey($targetId)->lockForUpdate()->firstOrFail();
                    abort_unless($original->adjustment_type === 'adjustment', 409, 'Only an adjustment can be reversed.');
                    abort_if(FinancialAdjustment::query()->where('reverses_adjustment_id', $original->id)->exists(), 409, 'This adjustment already has a reversal.');
                    $organizationId = $original->organization_id;
                    $currency = $original->currency;
                    $targetType = $original->target_type;
                    $targetId = $original->target_id;
                    $adjustmentType = 'reversal';
                    $creditsDelta = -$original->credits_delta;
                    $revenueDelta = -$original->revenue_delta_minor;
                    $costDelta = -$original->cost_delta_minor;
                    $reversesAdjustmentId = $original->id;
                    if ($creditsDelta !== 0) {
                        $walletId = Wallet::query()->where('organization_id', $organizationId)->value('id');
                    }
                }

                if ($creditsDelta !== 0) {
                    $wallet = $walletId === null
                        ? Wallet::query()->firstOrCreate(['organization_id' => $organizationId])
                        : Wallet::query()->whereKey($walletId)->firstOrFail();
                    $wallet = Wallet::query()->whereKey($wallet->id)->lockForUpdate()->firstOrFail();
                    $balanceBefore = (int) $wallet->balance_credits;
                    $balanceAfter = $balanceBefore + $creditsDelta;
                    abort_if($balanceAfter < 0, 409, 'The adjustment would make the wallet balance negative.');
                }

                $adjustment = FinancialAdjustment::query()->create([
                    'organization_id' => $organizationId,
                    'created_by' => $actor->id,
                    'reverses_adjustment_id' => $reversesAdjustmentId,
                    'target_type' => $targetType,
                    'target_id' => $targetId,
                    'adjustment_type' => $adjustmentType,
                    'currency' => $currency,
                    'credits_delta' => $creditsDelta,
                    'revenue_delta_minor' => $revenueDelta,
                    'cost_delta_minor' => $costDelta,
                    'reason' => $input['reason'],
                    'idempotency_key' => $input['idempotency_key'],
                    'request_hash' => $requestHash,
                ]);

                if ($creditsDelta !== 0) {
                    WalletTransaction::query()->create([
                        'wallet_id' => $wallet->id,
                        'organization_id' => $organizationId,
                        'financial_adjustment_id' => $adjustment->id,
                        'type' => $adjustmentType,
                        'credits_delta' => $creditsDelta,
                        'balance_before' => $balanceBefore,
                        'balance_after' => $balanceAfter,
                        'idempotency_key' => 'adjustment:'.$adjustment->id,
                        'created_by' => $actor->id,
                    ]);
                    $wallet->update(['balance_credits' => $balanceAfter]);
                }

                return $adjustment;
            });
        } catch (QueryException $exception) {
            $existing = FinancialAdjustment::query()->where('idempotency_key', $input['idempotency_key'])->first();
            if ($existing !== null && hash_equals($existing->request_hash, $requestHash)) {
                return $existing;
            }

            if ($input['target_type'] === 'payment' && FinancialAdjustment::query()
                ->where('target_type', 'payment')->where('target_id', $input['target_id'])
                ->where('adjustment_type', 'reversal')->exists()) {
                abort(409, 'This payment already has a reversal.');
            }

            if ($input['target_type'] === 'financial_adjustment' && FinancialAdjustment::query()
                ->where('reverses_adjustment_id', $input['target_id'])->exists()) {
                abort(409, 'This adjustment already has a reversal.');
            }

            throw $exception;
        }
    }
}
