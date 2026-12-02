<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateOrganizationRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user()?->account_type === 'staff'
            && in_array($this->user()?->role, ['super_admin', 'support', 'Super Admin'], true);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'code' => ['sometimes', 'string', 'max:64', 'alpha_dash', Rule::unique('organizations', 'code')->ignore($this->route('organization'))],
            'slug' => ['sometimes', 'string', 'max:100', 'alpha_dash', Rule::unique('organizations', 'slug')->ignore($this->route('organization'))],
            'name' => ['sometimes', 'string', 'max:255'],
            'email' => ['sometimes', 'email', 'max:255'],
            'phone' => ['sometimes', 'string', 'max:32'],
            'status' => ['sometimes', Rule::in(['active', 'inactive', 'suspended'])],
            'sms_enabled' => ['sometimes', 'boolean'],
            'call_transfer_enabled' => ['sometimes', 'boolean'],
            'caller_memory_enabled' => ['sometimes', 'boolean'],
            'currency' => ['sometimes', 'string', 'size:3'],
            'max_concurrent_calls' => ['sometimes', 'integer', 'between:1,100'],
        ];
    }
}
