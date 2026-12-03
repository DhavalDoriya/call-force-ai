<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\AdminIndexCampaignRequest;
use App\Http\Requests\Api\V1\CampaignContactsRequest;
use App\Http\Requests\Api\V1\ImportCampaignContactsRequest;
use App\Http\Requests\Api\V1\IndexCampaignRequest;
use App\Http\Requests\Api\V1\StoreCampaignRequest;
use App\Http\Resources\Api\V1\CampaignContactResource;
use App\Http\Resources\Api\V1\CampaignResource;
use App\Jobs\ProcessCampaignContact;
use App\Models\Agent;
use App\Models\Call;
use App\Models\CallLedgerEntry;
use App\Models\Campaign;
use App\Models\CampaignContact;
use App\Models\Organization;
use App\Models\OrganizationPhoneNumber;
use App\Services\CampaignImportService;
use App\Services\CampaignStartService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class CampaignController extends Controller
{
    public function adminIndex(AdminIndexCampaignRequest $request): AnonymousResourceCollection
    {
        abort_unless($this->canStaffManageCampaigns($request), 403);
        $filters = $request->validated();
        $query = Campaign::query()->with('agent:id,name', 'organization:id,name');
        $this->withContactSummary($query);

        foreach (['status', 'agent_id', 'organization_id'] as $filter) {
            if (isset($filters[$filter])) {
                $query->where($filter, $filters[$filter]);
            }
        }

        if (isset($filters['search'])) {
            $search = trim($filters['search']);
            $query->where('name', 'like', "%{$search}%");
        }

        return CampaignResource::collection($query
            ->orderBy($filters['sort_by'] ?? 'created_at', $filters['sort_dir'] ?? 'desc')
            ->orderBy('id')->paginate($filters['per_page'] ?? 10));
    }

    public function index(IndexCampaignRequest $request): AnonymousResourceCollection
    {
        $filters = $request->validated();
        $organizationIds = $this->organizationIdsForUser($request, $filters['organization_id'] ?? null);
        $query = Campaign::query()->with('agent:id,name')->whereIn('organization_id', $organizationIds);
        $this->withContactSummary($query);

        foreach (['status', 'agent_id'] as $filter) {
            if (isset($filters[$filter])) {
                $query->where($filter, $filters[$filter]);
            }
        }

        if (isset($filters['from'])) {
            $query->whereDate('created_at', '>=', $filters['from']);
        }

        if (isset($filters['to'])) {
            $query->whereDate('created_at', '<=', $filters['to']);
        }

        if (isset($filters['search'])) {
            $search = trim($filters['search']);
            $query->where('name', 'like', "%{$search}%");
        }

        return CampaignResource::collection($query
            ->orderBy($filters['sort_by'] ?? 'created_at', $filters['sort_dir'] ?? 'desc')
            ->orderBy('id')->paginate($filters['per_page'] ?? 10));
    }

    public function store(StoreCampaignRequest $request): JsonResponse
    {
        $data = $request->validated();
        $organizationId = $data['organization_id'] ?? $this->defaultManageableOrganizationId($request);
        $organization = $this->organizationForUser($request, $organizationId, true);
        $agent = Agent::query()->whereKey($data['agent_id'])
            ->where('organization_id', $organization->id)
            ->where('status', 'active')
            ->whereIn('call_direction', ['outbound', 'both'])
            ->first();
        $outboundNumber = OrganizationPhoneNumber::query()->whereKey($data['outbound_number_id'])
            ->where('organization_id', $organization->id)
            ->where('status', 'active')
            ->whereIn('direction', ['outbound', 'both'])
            ->first();

        if ($agent === null || $outboundNumber === null) {
            throw ValidationException::withMessages(['agent_id' => ['Choose an active outbound agent and number from this organization.']]);
        }

        $campaign = Campaign::query()->create([
            'organization_id' => $organization->id,
            'agent_id' => $agent->id,
            'outbound_number_id' => $outboundNumber->id,
            'created_by' => $request->user()->id,
            'name' => $data['name'],
            'description' => $data['description'] ?? null,
            'outbound_number_snapshot' => $outboundNumber->phone_e164,
        ]);

        return (new CampaignResource($campaign))->response()->setStatusCode(201);
    }

    public function show(Request $request, Campaign $campaign): CampaignResource
    {
        $this->ensureCanView($request, $campaign);

        return new CampaignResource($campaign);
    }

    public function import(ImportCampaignContactsRequest $request, Campaign $campaign, CampaignImportService $imports): JsonResponse
    {
        $this->ensureCanManage($request, $campaign);
        $summary = $imports->import($campaign, $request->file('file'));

        return response()->json(['data' => $summary]);
    }

    public function start(Request $request, Campaign $campaign, CampaignStartService $campaignStarts): JsonResponse
    {
        $this->ensureCanManage($request, $campaign);

        return response()->json(['data' => $campaignStarts->start($campaign)]);
    }

    public function pause(Request $request, Campaign $campaign): CampaignResource|JsonResponse
    {
        $this->ensureCanManage($request, $campaign);
        $result = DB::transaction(function () use ($campaign): Campaign|JsonResponse {
            $lockedCampaign = Campaign::query()->whereKey($campaign->id)->lockForUpdate()->firstOrFail();
            if ($lockedCampaign->status === 'paused') {
                return $lockedCampaign;
            }

            if (! in_array($lockedCampaign->status, ['queued', 'running'], true)) {
                return response()->json(['message' => 'Only a queued or running campaign can be paused.', 'status' => $lockedCampaign->status], 409);
            }

            $lockedCampaign->update(['status' => 'paused', 'paused_at' => now()]);

            return $lockedCampaign->refresh();
        });

        if ($result instanceof JsonResponse) {
            return $result;
        }

        $this->cancelInFlightCalls($result, 'pending', 'Campaign paused by user.');

        return new CampaignResource($result->refresh());
    }

    public function resume(Request $request, Campaign $campaign): CampaignResource|JsonResponse
    {
        $this->ensureCanManage($request, $campaign);
        if ($campaign->status === 'running') {
            return new CampaignResource($campaign);
        }

        if ($campaign->status !== 'paused') {
            return response()->json(['message' => 'Only a paused campaign can be resumed.', 'status' => $campaign->status], 409);
        }

        $contacts = DB::transaction(function () use ($campaign): array {
            $campaign = Campaign::query()->whereKey($campaign->id)->lockForUpdate()->firstOrFail();

            if ($campaign->status !== 'paused') {
                abort(409, 'Campaign is no longer paused.');
            }

            if (! DB::table('agent_campaign_locks')->where('campaign_id', $campaign->id)->exists()) {
                abort(409, 'Campaign resources are no longer reserved.');
            }

            $contacts = CampaignContact::query()->where('campaign_id', $campaign->id)
                ->where('status', 'pending')->get(['id', 'attempts']);
            $campaign->update(['status' => 'running', 'paused_at' => null]);
            DB::afterCommit(function () use ($contacts): void {
                foreach ($contacts as $contact) {
                    ProcessCampaignContact::dispatch($contact->id, (int) $contact->attempts + 1);
                }
            });

            return $contacts->all();
        });

        return new CampaignResource($campaign->refresh());
    }

    public function stop(Request $request, Campaign $campaign): CampaignResource|JsonResponse
    {
        $this->ensureCanManage($request, $campaign);
        $result = DB::transaction(function () use ($campaign): Campaign|JsonResponse {
            $lockedCampaign = Campaign::query()->whereKey($campaign->id)->lockForUpdate()->firstOrFail();
            if ($lockedCampaign->status === 'stopped') {
                return $lockedCampaign;
            }
            if (! in_array($lockedCampaign->status, ['queued', 'running', 'paused'], true)) {
                return response()->json(['message' => 'This campaign cannot be stopped.', 'status' => $lockedCampaign->status], 409);
            }

            $lockedCampaign->update(['status' => 'stopped', 'stopped_at' => now()]);
            CampaignContact::query()->where('campaign_id', $campaign->id)->where('status', 'pending')->update([
                'status' => 'cancelled',
                'completed_at' => now(),
                'updated_at' => now(),
            ]);

            return $lockedCampaign->refresh();
        });

        if ($result instanceof JsonResponse) {
            return $result;
        }

        $this->cancelInFlightCalls($result, 'cancelled', 'Campaign stopped by user.');
        $this->releaseResources($result);

        return new CampaignResource($result->refresh()->load('agent:id,name'));
    }

    public function progress(Request $request, Campaign $campaign): JsonResponse
    {
        $this->ensureCanView($request, $campaign);
        $counts = CampaignContact::query()->where('campaign_id', $campaign->id)
            ->selectRaw('status, COUNT(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');
        $statuses = ['pending', 'dialing', 'in_progress', 'ended', 'declined', 'unanswered', 'failed', 'cancelled'];
        $summary = [];

        foreach ($statuses as $status) {
            $summary[$status] = (int) ($counts[$status] ?? 0);
        }

        $activeContacts = CampaignContact::query()->where('campaign_id', $campaign->id)
            ->whereIn('status', ['dialing', 'in_progress'])
            ->orderBy('last_attempt_at')
            ->limit(10)
            ->get(['id', 'phone_e164', 'name', 'status', 'attempts', 'last_attempt_at']);

        $recentActivity = collect();

        if ($campaign->started_at !== null) {
            $recentActivity->push([
                'id' => 'campaign:started',
                'type' => 'campaign_started',
                'occurred_at' => $campaign->started_at->toDateTimeString(),
                'contact_id' => null,
                'contact_name' => null,
                'phone_e164' => null,
                'attempt' => null,
                'outcome' => null,
            ]);
        }

        $recentCalls = DB::table('calls')
            ->leftJoin('campaign_contacts', 'campaign_contacts.id', '=', 'calls.campaign_contact_id')
            ->where('calls.campaign_id', $campaign->id)
            ->orderByDesc('calls.started_at')
            ->limit(10)
            ->get([
                'calls.id',
                'calls.attempt_number',
                'calls.status',
                'calls.started_at',
                'calls.ended_at',
                'campaign_contacts.id as contact_id',
                'campaign_contacts.name as contact_name',
                'campaign_contacts.phone_e164',
            ]);

        foreach ($recentCalls as $call) {
            if ($call->started_at !== null) {
                $recentActivity->push([
                    'id' => $call->id.':started',
                    'type' => 'dialing_started',
                    'occurred_at' => $call->started_at,
                    'contact_id' => $call->contact_id,
                    'contact_name' => $call->contact_name,
                    'phone_e164' => $call->phone_e164,
                    'attempt' => (int) $call->attempt_number,
                    'outcome' => null,
                ]);
            }

            if ($call->ended_at !== null) {
                $recentActivity->push([
                    'id' => $call->id.':outcome',
                    'type' => 'outcome_recorded',
                    'occurred_at' => $call->ended_at,
                    'contact_id' => $call->contact_id,
                    'contact_name' => $call->contact_name,
                    'phone_e164' => $call->phone_e164,
                    'attempt' => (int) $call->attempt_number,
                    'outcome' => $call->status,
                ]);
            }
        }

        $recentActivity = $recentActivity->sortByDesc('occurred_at')->take(12)->values();

        return response()->json([
            'data' => [
                'total' => array_sum($summary),
                'by_status' => $summary,
                'active_contacts' => $activeContacts,
                'recent_activity' => $recentActivity,
            ],
        ]);
    }

    public function contacts(CampaignContactsRequest $request, Campaign $campaign): AnonymousResourceCollection
    {
        $this->ensureCanView($request, $campaign);
        $filters = $request->validated();

        $query = CampaignContact::query()->where('campaign_id', $campaign->id);

        if (isset($filters['search']) && trim($filters['search']) !== '') {
            $search = '%'.trim($filters['search']).'%';
            $query->where(function (Builder $contacts) use ($search): void {
                $contacts->where('phone_e164', 'like', $search)
                    ->orWhere('name', 'like', $search);
            });
        }

        if (isset($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        $sortColumn = ($filters['sort_by'] ?? 'created_at') === 'duration_seconds'
            ? 'total_duration_seconds'
            : ($filters['sort_by'] ?? 'created_at');

        return CampaignContactResource::collection($query
            ->orderBy($sortColumn, $filters['sort_dir'] ?? 'asc')->orderBy('id')
            ->paginate($filters['per_page'] ?? 10));
    }

    public function report(Request $request, Campaign $campaign): StreamedResponse
    {
        $this->ensureCanView($request, $campaign);

        return response()->streamDownload(function () use ($campaign): void {
            $output = fopen('php://output', 'w');
            fputcsv($output, ['Phone', 'Name', 'Context', 'Custom data', 'Status', 'Attempts', 'Duration seconds', 'Last failure reason']);

            foreach (CampaignContact::query()->where('campaign_id', $campaign->id)->orderBy('created_at')->cursor() as $contact) {
                fputcsv($output, [
                    $this->spreadsheetSafe($contact->phone_e164),
                    $this->spreadsheetSafe((string) $contact->name),
                    $this->spreadsheetSafe((string) $contact->context),
                    json_encode($contact->custom_data ?? [], JSON_UNESCAPED_UNICODE),
                    $this->spreadsheetSafe($contact->status),
                    $contact->attempts,
                    $contact->total_duration_seconds,
                    $this->spreadsheetSafe((string) $contact->last_failure_reason),
                ]);
            }

            fclose($output);
        }, 'campaign-'.$campaign->id.'-report.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function withContactSummary(Builder $query): void
    {
        $query->withCount([
            'contacts as completed_contacts_count' => fn (Builder $contacts): Builder => $contacts->whereIn('status', ['ended', 'declined', 'unanswered', 'failed', 'cancelled']),
            'contacts as remaining_contacts_count' => fn (Builder $contacts): Builder => $contacts->whereIn('status', ['pending', 'dialing', 'in_progress']),
            'contacts as active_contacts_count' => fn (Builder $contacts): Builder => $contacts->whereIn('status', ['dialing', 'in_progress']),
            'contacts as failed_contacts_count' => fn (Builder $contacts): Builder => $contacts->where('status', 'failed'),
        ]);
    }

    private function ensureCanView(Request $request, Campaign $campaign): void
    {
        abort_unless($this->canStaffManageCampaigns($request)
            || $this->organizationForUser($request, $campaign->organization_id, false) !== null, 404);
    }

    private function ensureCanManage(Request $request, Campaign $campaign): void
    {
        abort_unless($this->canStaffManageCampaigns($request)
            || $this->organizationForUser($request, $campaign->organization_id, true) !== null, 404);
    }

    private function canStaffManageCampaigns(Request $request): bool
    {
        $user = $request->user();
        $role = strtolower(str_replace(' ', '_', (string) $user?->role));

        return $user?->account_type === 'staff'
            && $user?->status === 'active'
            && in_array($role, ['super_admin', 'support'], true);
    }

    private function organizationForUser(Request $request, string $organizationId, bool $requireAdmin): ?Organization
    {
        $query = Organization::query()->whereKey($organizationId)->whereHas('users', function (Builder $builder) use ($request, $requireAdmin): void {
            $builder->where('user_id', $request->user()->id)->where('status', 'active');
            if ($requireAdmin) {
                $builder->whereIn('role', ['owner', 'admin']);
            }
        });

        return $query->first();
    }

    private function defaultManageableOrganizationId(Request $request): string
    {
        $organizationIds = Organization::query()->whereHas('users', fn (Builder $builder) => $builder
            ->where('user_id', $request->user()->id)
            ->where('status', 'active')
            ->whereIn('role', ['owner', 'admin']))
            ->orderBy('name')->pluck('organizations.id');

        if ($organizationIds->count() !== 1) {
            throw ValidationException::withMessages([
                'organization_id' => ['Choose one organization where you have admin access.'],
            ]);
        }

        return (string) $organizationIds->first();
    }

    /**
     * @return array<int, string>
     */
    private function organizationIdsForUser(Request $request, ?string $organizationId = null): array
    {
        abort_unless($request->user()?->account_type === 'organization', 403);

        $query = Organization::query()->whereHas('users', fn (Builder $builder) => $builder
            ->where('user_id', $request->user()->id)->where('status', 'active'));

        if ($organizationId !== null) {
            $query->whereKey($organizationId);
        }

        return $query->pluck('organizations.id')->all();
    }

    private function releaseResources(Campaign $campaign): void
    {
        DB::table('agent_campaign_locks')->where('campaign_id', $campaign->id)->delete();
        DB::table('active_campaign_numbers')->where('campaign_id', $campaign->id)->delete();
    }

    private function cancelInFlightCalls(Campaign $campaign, string $contactStatus, string $reason): void
    {
        $callIds = Call::query()->where('campaign_id', $campaign->id)
            ->whereIn('status', ['dialing', 'in_progress'])->pluck('id');

        foreach ($callIds as $callId) {
            DB::transaction(function () use ($callId, $contactStatus, $reason): void {
                $call = Call::query()->whereKey($callId)->lockForUpdate()->first();
                if ($call === null || ! in_array($call->status, ['dialing', 'in_progress'], true)) {
                    return;
                }

                $call->update([
                    'status' => 'cancelled',
                    'ended_at' => now(),
                    'failure_reason' => $reason,
                ]);
                CallLedgerEntry::query()->firstOrCreate(
                    ['call_id' => $call->id],
                    [
                        'organization_id' => $call->organization_id,
                        'agent_id' => $call->agent_id,
                        'currency' => Organization::query()->whereKey($call->organization_id)->value('currency') ?? 'INR',
                        'revenue_minor' => 0,
                        'cost_minor' => 0,
                        'profit_minor' => 0,
                        'credits_charged' => 0,
                        'revenue_rate_minor' => $call->revenue_rate_minor,
                        'cost_per_minute_minor' => $call->cost_per_minute_minor,
                    ],
                );
                CampaignContact::query()->whereKey($call->campaign_contact_id)->update([
                    'status' => $contactStatus,
                    'last_failure_reason' => $contactStatus === 'cancelled' ? $reason : null,
                    'completed_at' => $contactStatus === 'cancelled' ? now() : null,
                    'updated_at' => now(),
                ]);
                DB::table('organization_call_slots')->where('call_id', $call->id)->update([
                    'call_id' => null,
                    'acquired_at' => null,
                    'lease_expires_at' => null,
                    'updated_at' => now(),
                ]);
            });
        }
    }

    private function spreadsheetSafe(string $value): string
    {
        return preg_match('/^[=+@\-]/', $value) === 1 ? "'{$value}" : $value;
    }
}
