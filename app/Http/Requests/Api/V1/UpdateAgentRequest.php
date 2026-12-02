<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateAgentRequest extends FormRequest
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
            'organization_id' => ['sometimes', 'uuid', 'exists:organizations,id,deleted_at,NULL'],
            'code' => ['sometimes', 'string', 'max:64', 'alpha_dash', Rule::unique('agents', 'code')->ignore($this->route('agent'))],
            'name' => ['sometimes', 'string', 'max:255'],
            'phone_e164' => ['nullable', 'regex:/^\+[1-9]\d{7,14}$/'],
            'voice_provider' => ['nullable', 'string', 'max:80'],
            'voice_id' => ['nullable', 'string', 'max:255'],
            'voice_name' => ['nullable', 'string', 'max:255'],
            'languages' => ['nullable', 'array'],
            'languages.*' => ['string', 'max:16'],
            'call_direction' => ['sometimes', Rule::in(['inbound', 'outbound', 'both'])],
            'call_type' => ['sometimes', Rule::in(['sip', 'web'])],
            'status' => ['sometimes', Rule::in(['draft', 'active', 'inactive'])],
            'caller_memory_enabled' => ['sometimes', 'boolean'],
            'call_transfer_enabled' => ['sometimes', 'boolean'],
            'transfer_phone_e164' => ['nullable', 'required_if:call_transfer_enabled,true', 'regex:/^\+[1-9]\d{7,14}$/'],
        ];
    }
}
