<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\OrganizationPhoneNumberResource;
use App\Models\OrganizationPhoneNumber;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class OrganizationPhoneNumberController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        abort_unless($request->user()?->account_type === 'organization' && $request->user()?->status === 'active', 403);

        $query = OrganizationPhoneNumber::query()->where('status', 'active')
            ->whereIn('direction', ['outbound', 'both'])
            ->whereHas('organization', fn (Builder $builder) => $builder->where('status', 'active'))
            ->whereHas('organization.users', fn (Builder $builder) => $builder
                ->where('user_id', $request->user()->id)->where('status', 'active'));

        if ($request->filled('organization_id')) {
            $query->where('organization_id', $request->string('organization_id')->toString());
        }

        return OrganizationPhoneNumberResource::collection($query->orderByDesc('is_default')->orderBy('phone_e164')
            ->paginate(min(max($request->integer('per_page', 25), 1), 100)));
    }
}
