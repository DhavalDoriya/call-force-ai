<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\OrganizationAgentIndexRequest;
use App\Http\Resources\Api\V1\AgentResource;
use App\Models\Agent;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class OrganizationAgentController extends Controller
{
    public function index(OrganizationAgentIndexRequest $request): AnonymousResourceCollection
    {
        $filters = $request->validated();
        $query = Agent::query()->with('organization:id,name')
            ->where('status', 'active')
            ->whereIn('call_direction', ['outbound', 'both'])
            ->whereHas('organization', fn (Builder $builder) => $builder->where('status', 'active'))
            ->whereHas('organization.users', fn (Builder $builder) => $builder
                ->where('user_id', $request->user()->id)->where('status', 'active'));

        if (isset($filters['organization_id'])) {
            $query->where('organization_id', $filters['organization_id']);
        }

        return AgentResource::collection($query->orderBy('name')->paginate($filters['per_page'] ?? 10));
    }
}
