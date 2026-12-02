<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\AgentResource;
use App\Models\Agent;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class OrganizationAgentController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        abort_unless($request->user()?->account_type === 'organization' && $request->user()?->status === 'active', 403);
        $query = Agent::query()->with('organization:id,name')
            ->where('status', 'active')
            ->whereIn('call_direction', ['outbound', 'both'])
            ->whereHas('organization', fn (Builder $builder) => $builder->where('status', 'active'))
            ->whereHas('organization.users', fn (Builder $builder) => $builder
                ->where('user_id', $request->user()->id)->where('status', 'active'));

        if ($request->filled('organization_id')) {
            $query->where('organization_id', $request->string('organization_id')->toString());
        }

        return AgentResource::collection($query->orderBy('name')->paginate(min(max($request->integer('per_page', 10), 1), 100)));
    }
}
