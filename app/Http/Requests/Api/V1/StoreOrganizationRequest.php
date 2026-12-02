<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreOrganizationRequest extends FormRequest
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
            'code' => ['required', 'string', 'max:64', 'alpha_dash', 'unique:organizations,code'],
            'slug' => ['required', 'string', 'max:100', 'alpha_dash', 'unique:organizations,slug'],
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255'],
            'phone' => ['required', 'string', 'max:32'],
            'status' => ['sometimes', Rule::in(['active', 'inactive', 'suspended'])],
            'sms_enabled' => ['sometimes', 'boolean'],
            'call_transfer_enabled' => ['sometimes', 'boolean'],
            'caller_memory_enabled' => ['sometimes', 'boolean'],
            'currency' => ['sometimes', 'string', 'size:3'],
            'max_concurrent_calls' => ['sometimes', 'integer', 'between:1,100'],
        ];
    }
}
