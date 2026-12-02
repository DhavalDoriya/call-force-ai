<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\StoreOrganizationRequest;
use App\Http\Requests\Api\V1\UpdateOrganizationRequest;
use App\Http\Resources\Api\V1\AgentResource;
use App\Http\Resources\Api\V1\OrganizationResource;
use App\Models\Organization;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class OrganizationController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'search' => ['sometimes', 'string', 'max:255'],
            'status' => ['sometimes', 'in:active,inactive,suspended'],
            'created_from' => ['sometimes', 'date'],
            'created_to' => ['sometimes', 'date', 'after_or_equal:created_from'],
            'sms_enabled' => ['sometimes', 'boolean'],
            'call_transfer_enabled' => ['sometimes', 'boolean'],
            'caller_memory_enabled' => ['sometimes', 'boolean'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'sort_by' => ['sometimes', 'in:name,created_at,status,agents_count'],
            'sort_dir' => ['sometimes', 'in:asc,desc'],
        ]);
        $query = $this->filteredOrganizations($filters)->withCount('agents');
        $sortBy = $filters['sort_by'] ?? 'created_at';
        $sortDirection = $filters['sort_dir'] ?? 'desc';

        return OrganizationResource::collection($query->orderBy($sortBy, $sortDirection)->orderBy('id')->paginate($filters['per_page'] ?? 10));
    }

    /** @param array<string, mixed> $filters */
    private function filteredOrganizations(array $filters): Builder
    {
        $query = Organization::query();
        $search = trim((string) ($filters['search'] ?? ''));

        if ($search !== '') {
            $query->where(function (Builder $builder) use ($search): void {
                $builder->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('code', 'like', "%{$search}%");
            });
        }

        if (isset($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (isset($filters['created_from'])) {
            $query->whereDate('created_at', '>=', $filters['created_from']);
        }

        if (isset($filters['created_to'])) {
            $query->whereDate('created_at', '<=', $filters['created_to']);
        }

        foreach (['sms_enabled', 'call_transfer_enabled', 'caller_memory_enabled'] as $filter) {
            if (array_key_exists($filter, $filters)) {
                $query->where($filter, $filters[$filter]);
            }
        }

        return $query;
    }

    public function store(StoreOrganizationRequest $request): JsonResponse
    {
        $organization = Organization::query()->create([
            ...$request->validated(),
            'created_by' => $request->user()->id,
        ]);

        return (new OrganizationResource($organization))->response()->setStatusCode(Response::HTTP_CREATED);
    }

    public function show(Organization $organization): OrganizationResource
    {
        return new OrganizationResource($organization->loadCount('agents'));
    }

    public function update(UpdateOrganizationRequest $request, Organization $organization): OrganizationResource
    {
        $organization->update($request->validated());

        return new OrganizationResource($organization->refresh()->loadCount('agents'));
    }

    public function destroy(Organization $organization): Response
    {
        if ($organization->campaigns()->whereIn('status', ['queued', 'running', 'paused'])->exists()) {
            return response()->json(['message' => 'End active campaigns before deleting this organization.'], 409);
        }

        $organization->delete();

        return response()->noContent();
    }

    public function activate(Organization $organization): OrganizationResource
    {
        $organization->update(['status' => 'active']);

        return new OrganizationResource($organization);
    }

    public function deactivate(Organization $organization): OrganizationResource
    {
        $organization->update(['status' => 'inactive']);

        return new OrganizationResource($organization);
    }

    public function summary(Request $request, Organization $organization): JsonResponse
    {
        $organization->load(['agents' => fn (HasMany $query) => $query->latest()->limit(10)])->loadCount('agents');
        $canViewWallet = in_array(strtolower(str_replace(' ', '_', (string) $request->user()?->role)), ['super_admin', 'finance'], true);
        if ($canViewWallet) {
            $organization->load(['wallet.transactions' => fn (HasMany $query) => $query->latest()->limit(10)]);
        }

        return response()->json([
            'data' => [
                'organization' => new OrganizationResource($organization),
                'agents' => AgentResource::collection($organization->agents),
                'wallet' => ! $canViewWallet || $organization->wallet === null ? null : [
                    'balance_credits' => $organization->wallet->balance_credits,
                    'transactions' => $organization->wallet->transactions->map(fn ($transaction): array => [
                        'id' => $transaction->id,
                        'type' => $transaction->type,
                        'credits_delta' => $transaction->credits_delta,
                        'balance_after' => $transaction->balance_after,
                        'created_at' => $transaction->created_at->toISOString(),
                    ]),
                ],
            ],
        ]);
    }

    public function bulkAction(Request $request): JsonResponse
    {
        $data = $request->validate([
            'action' => ['required', 'in:activate,deactivate,delete'],
            'ids' => ['required', 'array', 'min:1', 'max:100'],
            'ids.*' => ['required', 'uuid'],
            'confirmed' => ['required_if:action,delete', 'accepted'],
        ]);
        $results = [];

        foreach ($data['ids'] as $id) {
            $organization = Organization::query()->find($id);

            if ($organization === null) {
                $results[] = ['id' => $id, 'success' => false, 'message' => 'Organization not found.'];

                continue;
            }

            if ($data['action'] === 'delete' && $organization->campaigns()->whereIn('status', ['queued', 'running', 'paused'])->exists()) {
                $results[] = ['id' => $id, 'success' => false, 'message' => 'Organization has an active campaign.'];

                continue;
            }

            if ($data['action'] === 'delete') {
                $organization->delete();
            } else {
                $organization->update(['status' => $data['action'] === 'activate' ? 'active' : 'inactive']);
            }

            $results[] = ['id' => $id, 'success' => true];
        }

        return response()->json(['data' => $results]);
    }

    public function export(Request $request): StreamedResponse
    {
        $filters = $request->validate([
            'search' => ['sometimes', 'string', 'max:255'],
            'status' => ['sometimes', 'in:active,inactive,suspended'],
            'created_from' => ['sometimes', 'date'],
            'created_to' => ['sometimes', 'date', 'after_or_equal:created_from'],
            'sms_enabled' => ['sometimes', 'boolean'],
            'call_transfer_enabled' => ['sometimes', 'boolean'],
            'caller_memory_enabled' => ['sometimes', 'boolean'],
        ]);
        $query = $this->filteredOrganizations($filters)->orderBy('name');

        return response()->streamDownload(function () use ($query): void {
            $output = fopen('php://output', 'w');
            fputcsv($output, ['Code', 'Name', 'Email', 'Phone', 'Status', 'Created at']);

            foreach ($query->cursor() as $organization) {
                fputcsv($output, array_map($this->spreadsheetSafe(...), [
                    $organization->code,
                    $organization->name,
                    $organization->email,
                    $organization->phone,
                    $organization->status,
                    $organization->created_at->toISOString(),
                ]));
            }

            fclose($output);
        }, 'organizations.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function spreadsheetSafe(string $value): string
    {
        return preg_match('/^[=+@\-]/', $value) === 1 ? "'{$value}" : $value;
    }
}
