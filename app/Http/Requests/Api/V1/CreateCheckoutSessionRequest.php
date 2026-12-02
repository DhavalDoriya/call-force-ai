<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CreateCheckoutSessionRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        return $this->user()?->account_type === 'organization' && $this->user()?->status === 'active';
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'organization_id' => [
                'sometimes',
                'uuid',
                Rule::exists('organization_users', 'organization_id')
                    ->where('user_id', $this->user()?->id)
                    ->where('status', 'active')
                    ->whereIn('role', ['owner', 'admin']),
            ],
            'package_id' => ['required', 'uuid', Rule::exists('packages', 'id')->where('status', 'active')->whereNull('deleted_at')],
            'idempotency_key' => ['required', 'string', 'max:255'],
        ];
    }
}
