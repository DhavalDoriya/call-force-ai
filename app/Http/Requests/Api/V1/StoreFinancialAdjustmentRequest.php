<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Validator;

class StoreFinancialAdjustmentRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user()?->account_type === 'staff'
            && $this->user()?->status === 'active'
            && $this->user()?->role === 'super_admin';
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'target_type' => ['required', 'in:call_ledger_entry,wallet,payment,financial_adjustment'],
            'target_id' => ['required', 'uuid'],
            'adjustment_type' => ['required', 'in:adjustment,reversal'],
            'credits_delta' => ['sometimes', 'integer', 'min:-1000000000', 'max:1000000000'],
            'revenue_delta_minor' => ['sometimes', 'integer', 'min:-1000000000000', 'max:1000000000000'],
            'cost_delta_minor' => ['sometimes', 'integer', 'min:-1000000000000', 'max:1000000000000'],
            'reason' => ['required', 'string', 'min:5', 'max:500'],
            'idempotency_key' => ['required', 'string', 'max:128'],
        ];
    }

    public function after(): array
    {
        return [function (Validator $validator): void {
            if ($validator->errors()->hasAny(['target_type', 'adjustment_type'])) {
                return;
            }

            $targetType = $this->string('target_type')->toString();
            $adjustmentType = $this->string('adjustment_type')->toString();
            $creditsDelta = $this->integer('credits_delta');
            $revenueDelta = $this->integer('revenue_delta_minor');
            $costDelta = $this->integer('cost_delta_minor');

            if ($targetType === 'payment' && $adjustmentType !== 'reversal') {
                $validator->errors()->add('adjustment_type', 'Payments can only be reversed.');
            }

            if ($targetType === 'financial_adjustment' && $adjustmentType !== 'reversal') {
                $validator->errors()->add('adjustment_type', 'An adjustment can only be targeted for reversal.');
            }

            if (in_array($targetType, ['wallet', 'call_ledger_entry'], true) && $adjustmentType !== 'adjustment') {
                $validator->errors()->add('adjustment_type', 'Wallet and call ledger targets require an adjustment.');
            }

            if ($targetType === 'wallet' && ($creditsDelta === 0 || $revenueDelta !== 0 || $costDelta !== 0)) {
                $validator->errors()->add('credits_delta', 'Wallet adjustments require a non-zero credit change and no call ledger changes.');
            }

            if ($targetType === 'call_ledger_entry'
                && $revenueDelta === 0 && $costDelta === 0 && $creditsDelta === 0) {
                $validator->errors()->add('revenue_delta_minor', 'Provide at least one non-zero adjustment amount.');
            }

            if (in_array($targetType, ['payment', 'financial_adjustment'], true)
                && ($creditsDelta !== 0 || $revenueDelta !== 0 || $costDelta !== 0)) {
                $validator->errors()->add('target_type', 'Reversals derive their amounts from the original record.');
            }
        }];
    }
}
