<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCampaignRequest extends FormRequest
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
            'agent_id' => ['required', 'uuid', 'exists:agents,id'],
            'outbound_number_id' => ['required', 'uuid', 'exists:organization_phone_numbers,id'],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
