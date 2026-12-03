<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\OrganizationPhoneNumberIndexRequest;
use App\Http\Resources\Api\V1\OrganizationPhoneNumberResource;
use App\Models\OrganizationPhoneNumber;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class OrganizationPhoneNumberController extends Controller
{
    public function index(OrganizationPhoneNumberIndexRequest $request): AnonymousResourceCollection
    {
        $filters = $request->validated();

        $query = OrganizationPhoneNumber::query()->where('status', 'active')
            ->whereIn('direction', ['outbound', 'both'])
            ->whereHas('organization', fn (Builder $builder) => $builder->where('status', 'active'))
            ->whereHas('organization.users', fn (Builder $builder) => $builder
                ->where('user_id', $request->user()->id)->where('status', 'active'));

        if (isset($filters['organization_id'])) {
            $query->where('organization_id', $filters['organization_id']);
        }

        return OrganizationPhoneNumberResource::collection($query->orderByDesc('is_default')->orderBy('phone_e164')
            ->paginate($filters['per_page'] ?? 10));
    }
}
