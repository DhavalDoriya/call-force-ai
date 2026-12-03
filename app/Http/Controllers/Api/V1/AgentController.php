<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\IndexAgentRequest;
use App\Http\Requests\Api\V1\StoreAgentRequest;
use App\Http\Requests\Api\V1\UpdateAgentRequest;
use App\Http\Resources\Api\V1\AgentResource;
use App\Models\Agent;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

class AgentController extends Controller
{
    public function index(IndexAgentRequest $request): AnonymousResourceCollection
    {
        $filters = $request->validated();
        $query = Agent::query()->with('organization:id,name');

        foreach (['organization_id', 'status', 'call_direction', 'call_type'] as $filter) {
            if (isset($filters[$filter])) {
                $query->where($filter, $filters[$filter]);
            }
        }

        if (isset($filters['search'])) {
            $search = trim($filters['search']);
            $query->where(fn (Builder $builder) => $builder->where('name', 'like', "%{$search}%")
                ->orWhere('code', 'like', "%{$search}%"));
        }

        return AgentResource::collection($query
            ->orderBy($filters['sort_by'] ?? 'created_at', $filters['sort_dir'] ?? 'desc')
            ->orderBy('id')
            ->paginate($filters['per_page'] ?? 10));
    }

    public function store(StoreAgentRequest $request): JsonResponse
    {
        $agent = Agent::query()->create([
            ...$request->validated(),
            'created_by' => $request->user()->id,
        ]);

        return (new AgentResource($agent->load('organization:id,name')))->response()->setStatusCode(Response::HTTP_CREATED);
    }

    public function show(Agent $agent): AgentResource
    {
        return new AgentResource($agent->load('organization:id,name'));
    }

    public function update(UpdateAgentRequest $request, Agent $agent): AgentResource|Response
    {
        $validated = $request->validated();

        if (isset($validated['status']) && $validated['status'] !== 'active'
            && $agent->campaigns()->whereIn('status', ['queued', 'running', 'paused'])->exists()) {
            return response()->json(['message' => 'End active campaigns before deactivating this agent.'], 409);
        }

        $agent->update($validated);

        return new AgentResource($agent->refresh()->load('organization:id,name'));
    }

    public function destroy(Agent $agent): Response
    {
        if ($agent->campaigns()->whereIn('status', ['queued', 'running', 'paused'])->exists()) {
            return response()->json(['message' => 'End active campaigns before deleting this agent.'], 409);
        }

        $agent->delete();

        return response()->noContent();
    }
}
