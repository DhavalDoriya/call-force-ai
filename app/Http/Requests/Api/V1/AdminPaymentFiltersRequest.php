<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class AdminPaymentFiltersRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        $role = strtolower(str_replace(' ', '_', (string) $this->user()?->role));

        return $this->user()?->account_type === 'staff'
            && $this->user()?->status === 'active'
            && in_array($role, ['super_admin', 'finance'], true);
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
            'organization' => ['sometimes', 'string', 'max:255'],
            'status' => ['sometimes', 'in:pending,paid,failed,refunded'],
            'provider' => ['sometimes', 'string', 'max:32'],
            'from' => ['sometimes', 'date'],
            'to' => ['sometimes', 'date', 'after_or_equal:from'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'sort_by' => ['sometimes', 'in:package_name,amount_minor,credits,status,paid_at,created_at'],
            'sort_dir' => ['sometimes', 'in:asc,desc'],
        ];
    }
}
