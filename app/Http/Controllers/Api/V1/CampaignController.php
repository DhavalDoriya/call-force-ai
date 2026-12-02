<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\ImportCampaignContactsRequest;
use App\Http\Requests\Api\V1\StoreCampaignRequest;
use App\Http\Resources\Api\V1\CampaignContactResource;
use App\Http\Resources\Api\V1\CampaignResource;
use App\Jobs\ProcessCampaignContact;
use App\Models\Agent;
use App\Models\Campaign;
use App\Models\CampaignContact;
use App\Models\Organization;
use App\Models\OrganizationPhoneNumber;
use App\Services\CampaignImportService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class CampaignController extends Controller
{
    public function adminIndex(Request $request): AnonymousResourceCollection
    {
        abort_unless($this->canStaffManageCampaigns($request), 403);
        $query = Campaign::query()->with('agent:id,name', 'organization:id,name');

        foreach (['status', 'agent_id', 'organization_id'] as $filter) {
            if ($request->filled($filter)) {
                $query->where($filter, $request->input($filter));
            }
        }

        if ($request->filled('search')) {
            $search = $request->string('search')->trim()->toString();
            $query->where('name', 'like', "%{$search}%");
        }

        return CampaignResource::collection($query->latest()->paginate(min(max($request->integer('per_page', 25), 1), 100)));
    }

    public function index(Request $request): AnonymousResourceCollection
    {
        $organizationIds = $this->organizationIdsForUser($request);
        $query = Campaign::query()->whereIn('organization_id', $organizationIds);

        foreach (['status', 'agent_id'] as $filter) {
            if ($request->filled($filter)) {
                $query->where($filter, $request->input($filter));
            }
        }

        if ($request->filled('from')) {
            $query->whereDate('created_at', '>=', $request->date('from'));
        }

        if ($request->filled('to')) {
            $query->whereDate('created_at', '<=', $request->date('to'));
        }

        if ($request->filled('search')) {
            $search = $request->string('search')->trim()->toString();
            $query->where('name', 'like', "%{$search}%");
        }

        return CampaignResource::collection($query->latest()->paginate(min(max($request->integer('per_page', 25), 1), 100)));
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

    public function start(Request $request, Campaign $campaign): JsonResponse
    {
        $this->ensureCanManage($request, $campaign);
        if (in_array($campaign->status, ['queued', 'running'], true)) {
            return response()->json(['data' => ['status' => $campaign->status, 'contact_count' => $campaign->contact_count]]);
        }

        $contactIds = DB::transaction(function () use ($campaign): array {
            $campaign = Campaign::query()->whereKey($campaign->id)->lockForUpdate()->firstOrFail();

            if ($campaign->status !== 'draft') {
                abort(409, 'Only a draft campaign can be started.');
            }

            $organization = Organization::query()->whereKey($campaign->organization_id)->lockForUpdate()->firstOrFail();
            $agent = Agent::query()->whereKey($campaign->agent_id)->lockForUpdate()->firstOrFail();
            $contacts = CampaignContact::query()->where('campaign_id', $campaign->id)->orderBy('id')->get(['id', 'phone_e164', 'attempts']);

            if ($organization->status !== 'active' || $agent->status !== 'active'
                || ! in_array($agent->call_direction, ['outbound', 'both'], true) || $contacts->isEmpty()) {
                abort(409, 'Campaign needs an active organization, outbound agent, and imported contacts.');
            }

            if ((int) ($organization->wallet()->value('balance_credits') ?? 0) < 1) {
                abort(409, 'Add wallet credits before starting a campaign.');
            }

            if (DB::table('agent_campaign_locks')->where('agent_id', $agent->id)->exists()) {
                abort(409, 'This agent already has an active campaign.');
            }

            $phoneNumbers = $contacts->pluck('phone_e164');
            $conflicts = DB::table('active_campaign_numbers')
                ->where('organization_id', $organization->id)
                ->whereIn('phone_e164', $phoneNumbers)
                ->count();

            if ($conflicts > 0) {
                abort(409, "{$conflicts} contact phone number(s) are reserved by another active campaign.");
            }

            try {
                DB::table('agent_campaign_locks')->insert([
                    'agent_id' => $agent->id,
                    'campaign_id' => $campaign->id,
                    'organization_id' => $organization->id,
                    'locked_at' => now(),
                ]);

                $now = now();
                $reservations = $contacts->map(fn (CampaignContact $contact): array => [
                    'id' => (string) Str::uuid(),
                    'organization_id' => $organization->id,
                    'campaign_id' => $campaign->id,
                    'contact_id' => $contact->id,
                    'phone_e164' => $contact->phone_e164,
                    'created_at' => $now,
                    'updated_at' => $now,
                ])->all();

                foreach (array_chunk($reservations, 500) as $chunk) {
                    DB::table('active_campaign_numbers')->insert($chunk);
                }
            } catch (QueryException) {
                abort(409, 'Another campaign reserved this agent or one of these phone numbers.');
            }

            $campaign->update(['status' => 'queued', 'started_at' => now()]);
            DB::afterCommit(function () use ($contacts): void {
                foreach ($contacts as $contact) {
                    ProcessCampaignContact::dispatch($contact->id, (int) $contact->attempts + 1);
                }
            });

            return $contacts->pluck('id')->all();
        });

        return response()->json([
            'data' => ['status' => 'queued', 'contact_count' => count($contactIds)],
        ]);
    }

    public function pause(Request $request, Campaign $campaign): CampaignResource|JsonResponse
    {
        $this->ensureCanManage($request, $campaign);
        if ($campaign->status === 'paused') {
            return new CampaignResource($campaign);
        }

        if (! in_array($campaign->status, ['queued', 'running'], true)) {
            return response()->json(['message' => 'Only a queued or running campaign can be paused.', 'status' => $campaign->status], 409);
        }

        $campaign->update(['status' => 'paused', 'paused_at' => now()]);

        return new CampaignResource($campaign->refresh());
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
        if ($campaign->status === 'stopped') {
            return new CampaignResource($campaign);
        }

        if (! in_array($campaign->status, ['queued', 'running', 'paused'], true)) {
            return response()->json(['message' => 'This campaign cannot be stopped.', 'status' => $campaign->status], 409);
        }

        DB::transaction(function () use ($campaign): void {
            $lockedCampaign = Campaign::query()->whereKey($campaign->id)->lockForUpdate()->firstOrFail();
            $lockedCampaign->update(['status' => 'stopped', 'stopped_at' => now()]);
            CampaignContact::query()->where('campaign_id', $campaign->id)->where('status', 'pending')->update([
                'status' => 'cancelled',
                'completed_at' => now(),
                'updated_at' => now(),
            ]);

            $hasInFlightCall = DB::table('calls')->where('campaign_id', $campaign->id)
                ->whereIn('status', ['dialing', 'in_progress'])->exists();
            if (! $hasInFlightCall) {
                $this->releaseResources($lockedCampaign);
            }
        });

        return new CampaignResource($campaign->refresh()->load('agent:id,name'));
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

        return response()->json(['data' => ['total' => array_sum($summary), 'by_status' => $summary]]);
    }

    public function contacts(Request $request, Campaign $campaign): AnonymousResourceCollection
    {
        $this->ensureCanView($request, $campaign);

        return CampaignContactResource::collection(CampaignContact::query()
            ->where('campaign_id', $campaign->id)->orderBy('created_at')
            ->paginate(min(max($request->integer('per_page', 25), 1), 100)));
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
    private function organizationIdsForUser(Request $request): array
    {
        abort_unless($request->user()?->account_type === 'organization', 403);

        $query = Organization::query()->whereHas('users', fn (Builder $builder) => $builder
            ->where('user_id', $request->user()->id)->where('status', 'active'));

        if ($request->filled('organization_id')) {
            $query->whereKey($request->string('organization_id')->toString());
        }

        return $query->pluck('organizations.id')->all();
    }

    private function releaseResources(Campaign $campaign): void
    {
        DB::table('agent_campaign_locks')->where('campaign_id', $campaign->id)->delete();
        DB::table('active_campaign_numbers')->where('campaign_id', $campaign->id)->delete();
    }

    private function spreadsheetSafe(string $value): string
    {
        return preg_match('/^[=+@\-]/', $value) === 1 ? "'{$value}" : $value;
    }
}
