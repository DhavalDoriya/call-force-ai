<?php

namespace App\Http\Requests\Api\V1;

use App\Models\Campaign;
use App\Models\Organization;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class CampaignContactsRequest extends FormRequest
{
    /**
     * Determine if the user is authorized to make this request.
     */
    public function authorize(): bool
    {
        $campaign = $this->route('campaign');
        $user = $this->user();
        $role = strtolower(str_replace(' ', '_', (string) $user?->role));

        if ($campaign instanceof Campaign
            && $user?->account_type === 'staff'
            && $user?->status === 'active'
            && in_array($role, ['super_admin', 'support'], true)) {
            return true;
        }

        return $campaign instanceof Campaign
            && Organization::query()->whereKey($campaign->organization_id)->whereHas('users', fn ($query) => $query
                ->where('user_id', $user?->id)
                ->where('status', 'active'))
                ->exists();
    }

    protected function failedAuthorization(): void
    {
        throw new NotFoundHttpException;
    }

    /**
     * Get the validation rules that apply to the request.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'search' => ['sometimes', 'string', 'max:255'],
            'status' => ['sometimes', 'in:pending,dialing,in_progress,ended,declined,unanswered,failed,cancelled'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'sort_by' => ['sometimes', 'in:phone_e164,status,attempts,duration_seconds,created_at'],
            'sort_dir' => ['sometimes', 'in:asc,desc'],
        ];
    }
}
