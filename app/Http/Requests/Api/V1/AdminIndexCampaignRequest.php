<?php

namespace App\Http\Requests\Api\V1;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

class AdminIndexCampaignRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        $user = $this->user();
        $role = strtolower(str_replace(' ', '_', (string) $user?->role));

        return $user?->account_type === 'staff'
            && $user?->status === 'active'
            && in_array($role, ['super_admin', 'support'], true);
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'status' => ['sometimes', 'in:draft,queued,running,paused,stopped,completed,failed'],
            'agent_id' => ['sometimes', 'uuid', 'exists:agents,id'],
            'organization_id' => ['sometimes', 'uuid', 'exists:organizations,id'],
            'search' => ['sometimes', 'string', 'max:255'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'sort_by' => ['sometimes', 'in:name,status,contact_count,created_at'],
            'sort_dir' => ['sometimes', 'in:asc,desc'],
        ];
    }
}
