<?php

namespace App\Services;

use App\Jobs\ProcessCampaignContact;
use App\Models\Agent;
use App\Models\Campaign;
use App\Models\CampaignContact;
use App\Models\Organization;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class CampaignStartService
{
    /**
     * @return array{status: string, contact_count: int}
     */
    public function start(Campaign $campaign): array
    {
        if (in_array($campaign->status, ['queued', 'running'], true)) {
            return ['status' => $campaign->status, 'contact_count' => $campaign->contact_count];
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

        return ['status' => 'queued', 'contact_count' => count($contactIds)];
    }
}
