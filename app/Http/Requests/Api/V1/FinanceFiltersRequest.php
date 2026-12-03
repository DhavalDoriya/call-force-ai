<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class FinanceFiltersRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'organization_id' => ['sometimes', 'uuid', 'exists:organizations,id'],
            'agent_id' => ['sometimes', 'uuid', 'exists:agents,id'],
            'status' => ['sometimes', 'string', 'in:queued,dialing,in_progress,ended,declined,unanswered,failed,cancelled'],
            'from' => ['sometimes', 'date'],
            'to' => ['sometimes', 'date', 'after_or_equal:from'],
            'result' => ['sometimes', 'in:all,profit,loss'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'sort_by' => ['sometimes', 'in:occurred_at,revenue_minor,cost_minor,profit_minor,organization_name'],
            'sort_dir' => ['sometimes', 'in:asc,desc'],
        ];
    }
}
