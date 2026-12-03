<?php

namespace App\Services;

use App\Jobs\ProcessCampaignContact;
use App\Models\Call;
use App\Models\CallLedgerEntry;
use App\Models\Campaign;
use App\Models\CampaignContact;
use App\Models\Organization;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Throwable;

final class CampaignExecutionService
{
    public function __construct(private readonly FakeDialer $dialer) {}

    public function process(string $contactId, int $expectedAttempt): void
    {
        $claim = DB::transaction(fn (): array => $this->claim($contactId, $expectedAttempt));

        if ($claim['busy']) {
            ProcessCampaignContact::dispatch($contactId, $expectedAttempt)->delay(now()->addSeconds(2));

            return;
        }

        if ($claim['call_id'] === null) {
            return;
        }

        $this->finish($claim['call_id'], $this->dialer->dial());
    }

    public function fail(string $contactId, int $expectedAttempt, ?Throwable $exception): void
    {
        DB::transaction(function () use ($contactId, $expectedAttempt, $exception): void {
            $contact = CampaignContact::query()->whereKey($contactId)->lockForUpdate()->first();

            if ($contact === null) {
                return;
            }

            $campaign = Campaign::query()->whereKey($contact->campaign_id)->lockForUpdate()->first();

            if ($campaign === null || in_array($campaign->status, ['completed', 'stopped', 'failed'], true)) {
                return;
            }

            $call = Call::query()
                ->where('campaign_contact_id', $contact->id)
                ->where('attempt_number', $expectedAttempt)
                ->lockForUpdate()
                ->first();

            if ($call !== null && ! in_array($call->status, ['ended', 'declined', 'unanswered', 'failed', 'cancelled'], true)) {
                $call->update([
                    'status' => 'failed',
                    'ended_at' => now(),
                    'failure_reason' => $exception?->getMessage() ?? 'Campaign job failed.',
                ]);
                CallLedgerEntry::query()->firstOrCreate(
                    ['call_id' => $call->id],
                    [
                        'organization_id' => $call->organization_id,
                        'agent_id' => $call->agent_id,
                        'currency' => 'INR',
                        'revenue_minor' => 0,
                        'cost_minor' => 0,
                        'profit_minor' => 0,
                        'credits_charged' => 0,
                        'revenue_rate_minor' => $call->revenue_rate_minor,
                        'cost_per_minute_minor' => $call->cost_per_minute_minor,
                    ],
                );
                DB::table('organization_call_slots')->where('call_id', $call->id)->update([
                    'call_id' => null,
                    'acquired_at' => null,
                    'lease_expires_at' => null,
                    'updated_at' => now(),
                ]);
            }

            $reason = $exception?->getMessage() ?? 'Campaign job failed.';
            $contact->update([
                'status' => 'failed',
                'last_failure_reason' => $reason,
                'completed_at' => now(),
            ]);
            CampaignContact::query()->where('campaign_id', $campaign->id)->where('status', 'pending')->update([
                'status' => 'failed',
                'last_failure_reason' => 'Campaign processing failed.',
                'completed_at' => now(),
                'updated_at' => now(),
            ]);
            $campaign->update(['status' => 'failed']);
            $this->releaseCampaignResources($campaign);
        });
    }

    public function recoverExpiredCallSlots(): int
    {
        $slotIds = DB::table('organization_call_slots')
            ->whereNotNull('call_id')
            ->whereNotNull('lease_expires_at')
            ->where('lease_expires_at', '<=', now())
            ->orderBy('id')
            ->pluck('id');
        $recovered = 0;

        foreach ($slotIds as $slotId) {
            $didRecover = DB::transaction(function () use ($slotId): bool {
                $slotSnapshot = DB::table('organization_call_slots')->where('id', $slotId)->first();
                if ($slotSnapshot === null || $slotSnapshot->call_id === null) {
                    return false;
                }

                $call = Call::query()->whereKey($slotSnapshot->call_id)->lockForUpdate()->first();
                $contact = $call === null || $call->campaign_contact_id === null
                    ? null
                    : CampaignContact::query()->whereKey($call->campaign_contact_id)->lockForUpdate()->first();
                $campaign = $call === null || $call->campaign_id === null
                    ? null
                    : Campaign::query()->whereKey($call->campaign_id)->lockForUpdate()->first();
                $slot = DB::table('organization_call_slots')->where('id', $slotId)->lockForUpdate()->first();

                if ($slot === null || $slot->call_id !== $slotSnapshot->call_id
                    || $slot->lease_expires_at === null || $slot->lease_expires_at > now()) {
                    return false;
                }

                if ($call !== null && in_array($call->status, ['dialing', 'in_progress'], true)) {
                    $failureReason = 'The campaign call worker lease expired.';
                    $call->update([
                        'status' => 'failed',
                        'ended_at' => now(),
                        'failure_reason' => $failureReason,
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

                    if ($contact !== null) {
                        $contact->update([
                            'status' => 'failed',
                            'last_failure_reason' => $failureReason,
                            'completed_at' => now(),
                        ]);
                    }

                    if ($campaign !== null && ! in_array($campaign->status, ['completed', 'stopped', 'failed'], true)) {
                        CampaignContact::query()->where('campaign_id', $campaign->id)->where('status', 'pending')->update([
                            'status' => 'failed',
                            'last_failure_reason' => 'Campaign call worker lease expired.',
                            'completed_at' => now(),
                            'updated_at' => now(),
                        ]);
                        $campaign->update(['status' => 'failed']);
                    }
                }

                DB::table('organization_call_slots')->where('id', $slotId)->update([
                    'call_id' => null,
                    'acquired_at' => null,
                    'lease_expires_at' => null,
                    'updated_at' => now(),
                ]);

                if ($campaign !== null && in_array($campaign->status, ['completed', 'stopped', 'failed'], true)) {
                    $this->releaseCampaignResources($campaign);
                }

                return true;
            });

            if ($didRecover) {
                $recovered++;
            }
        }

        return $recovered;
    }

    /**
     * @return array{call_id: ?string, busy: bool}
     */
    private function claim(string $contactId, int $expectedAttempt): array
    {
        $contact = CampaignContact::query()->whereKey($contactId)->lockForUpdate()->first();

        if ($contact === null) {
            return ['call_id' => null, 'busy' => false];
        }

        $campaign = Campaign::query()->whereKey($contact->campaign_id)->lockForUpdate()->first();

        if ($campaign === null || ! in_array($campaign->status, ['queued', 'running'], true)) {
            return ['call_id' => null, 'busy' => false];
        }

        if ($contact->status === 'dialing') {
            $existingCall = Call::query()
                ->where('campaign_contact_id', $contact->id)
                ->where('attempt_number', $expectedAttempt)
                ->whereIn('status', ['dialing', 'in_progress'])
                ->first();

            return ['call_id' => $existingCall?->id, 'busy' => false];
        }

        if (! in_array($contact->status, ['pending', 'unanswered', 'failed'], true)
            || $contact->attempts + 1 !== $expectedAttempt
            || $expectedAttempt > $campaign->max_attempts) {
            return ['call_id' => null, 'busy' => false];
        }

        $organization = Organization::query()->whereKey($campaign->organization_id)->lockForUpdate()->first();

        if ($organization === null || $organization->status !== 'active') {
            return ['call_id' => null, 'busy' => false];
        }

        $hasAgentLock = DB::table('agent_campaign_locks')
            ->where('agent_id', $campaign->agent_id)
            ->where('campaign_id', $campaign->id)
            ->exists();
        $hasNumberReservation = DB::table('active_campaign_numbers')
            ->where('organization_id', $campaign->organization_id)
            ->where('campaign_id', $campaign->id)
            ->where('contact_id', $contact->id)
            ->exists();

        if (! $hasAgentLock || ! $hasNumberReservation) {
            return ['call_id' => null, 'busy' => false];
        }

        $hasActiveCampaignCall = Call::query()
            ->where('campaign_id', $campaign->id)
            ->whereIn('status', ['dialing', 'in_progress'])
            ->exists();

        if ($hasActiveCampaignCall) {
            return ['call_id' => null, 'busy' => true];
        }

        $slot = $this->availableSlot($organization);

        if ($slot === null) {
            return ['call_id' => null, 'busy' => true];
        }

        $now = now();
        $call = Call::query()->create([
            'organization_id' => $campaign->organization_id,
            'agent_id' => $campaign->agent_id,
            'campaign_id' => $campaign->id,
            'campaign_contact_id' => $contact->id,
            'attempt_number' => $expectedAttempt,
            'direction' => 'outbound',
            'status' => 'dialing',
            'from_phone_e164' => $campaign->outbound_number_snapshot,
            'to_phone_e164' => $contact->phone_e164,
            'revenue_rate_minor' => (int) config('campaigns.revenue_per_answered_call_minor', 1000),
            'cost_per_minute_minor' => (int) config('campaigns.cost_per_started_minute_minor', 250),
            'started_at' => $now,
        ]);

        DB::table('organization_call_slots')->where('id', $slot->id)->update([
            'call_id' => $call->id,
            'acquired_at' => $now,
            'lease_expires_at' => $now->copy()->addMinutes(10),
            'updated_at' => $now,
        ]);

        $contact->update([
            'status' => 'dialing',
            'attempts' => $expectedAttempt,
            'last_attempt_at' => $now,
            'completed_at' => null,
        ]);

        if ($campaign->status === 'queued') {
            $campaign->update(['status' => 'running', 'started_at' => $campaign->started_at ?? $now]);
        }

        return ['call_id' => $call->id, 'busy' => false];
    }

    private function finish(string $callId, DialerOutcome $outcome): void
    {
        DB::transaction(function () use ($callId, $outcome): void {
            $call = Call::query()->whereKey($callId)->lockForUpdate()->first();

            if ($call === null || CallLedgerEntry::query()->where('call_id', $call->id)->exists()) {
                return;
            }

            $contact = CampaignContact::query()->whereKey($call->campaign_contact_id)->lockForUpdate()->first();
            $campaign = Campaign::query()->whereKey($call->campaign_id)->lockForUpdate()->first();

            if ($contact === null || $campaign === null) {
                return;
            }

            if (in_array($campaign->status, ['paused', 'stopped'], true)) {
                $contactStatus = $campaign->status === 'stopped' ? 'cancelled' : 'pending';
                $reason = $campaign->status === 'stopped' ? 'Campaign stopped by user.' : 'Campaign paused by user.';

                $call->update([
                    'status' => 'cancelled',
                    'ended_at' => now(),
                    'failure_reason' => $reason,
                ]);
                $contact->update([
                    'status' => $contactStatus,
                    'last_failure_reason' => $contactStatus === 'cancelled' ? $reason : null,
                    'completed_at' => $contactStatus === 'cancelled' ? now() : null,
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
                DB::table('organization_call_slots')->where('call_id', $call->id)->update([
                    'call_id' => null,
                    'acquired_at' => null,
                    'lease_expires_at' => null,
                    'updated_at' => now(),
                ]);

                if ($campaign->status === 'stopped') {
                    CampaignContact::query()->where('campaign_id', $campaign->id)->where('status', 'pending')->update([
                        'status' => 'cancelled',
                        'completed_at' => now(),
                        'updated_at' => now(),
                    ]);
                    $this->releaseCampaignResources($campaign);
                }

                return;
            }

            $call->update(['status' => 'in_progress']);
            $status = $outcome->status;
            $duration = $outcome->durationSeconds;
            $failureReason = null;
            $creditsCharged = 0;
            $revenue = 0;
            $cost = 0;

            if ($status === 'ended') {
                $organization = Organization::query()->whereKey($call->organization_id)->lockForUpdate()->firstOrFail();
                $wallet = Wallet::query()->firstOrCreate(['organization_id' => $organization->id]);
                $wallet = Wallet::query()->whereKey($wallet->id)->lockForUpdate()->firstOrFail();
                $creditCost = (int) config('campaigns.credits_per_answered_call', 1);

                if ($wallet->balance_credits < $creditCost) {
                    $status = 'failed';
                    $failureReason = 'Insufficient wallet credits.';
                    $campaign->update(['status' => 'paused', 'paused_at' => now()]);
                } else {
                    $balanceBefore = (int) $wallet->balance_credits;
                    $balanceAfter = $balanceBefore - $creditCost;
                    $creditsCharged = $creditCost;
                    $revenue = (int) $call->revenue_rate_minor;
                    $cost = (int) ceil($duration / 60) * (int) $call->cost_per_minute_minor;
                    $wallet->update([
                        'balance_credits' => $balanceAfter,
                        'credits_used' => (int) $wallet->credits_used + $creditCost,
                    ]);
                    WalletTransaction::query()->firstOrCreate(
                        ['idempotency_key' => 'call:'.$call->id],
                        [
                            'wallet_id' => $wallet->id,
                            'organization_id' => $organization->id,
                            'call_id' => $call->id,
                            'type' => 'debit',
                            'credits_delta' => -$creditCost,
                            'balance_before' => $balanceBefore,
                            'balance_after' => $balanceAfter,
                        ],
                    );
                }
            } elseif (! in_array($status, ['declined', 'unanswered', 'failed'], true)) {
                $status = 'failed';
                $failureReason = 'The fake dialer returned an unsupported result.';
            }

            $retryable = in_array($status, ['unanswered', 'failed'], true)
                && $failureReason !== 'Insufficient wallet credits.'
                && $call->attempt_number < $campaign->max_attempts;
            $contactStatus = $retryable ? 'pending' : $status;
            $finishedAt = now();

            $call->update([
                'status' => $status,
                'duration_seconds' => $duration,
                'credits_charged' => $creditsCharged,
                'ended_at' => $finishedAt,
                'failure_reason' => $failureReason,
            ]);
            $contact->update([
                'status' => $contactStatus,
                'total_duration_seconds' => (int) $contact->total_duration_seconds + $duration,
                'last_failure_reason' => $failureReason ?? ($status === 'unanswered' ? 'No answer.' : null),
                'completed_at' => $retryable ? null : $finishedAt,
            ]);
            CallLedgerEntry::query()->create([
                'call_id' => $call->id,
                'organization_id' => $call->organization_id,
                'agent_id' => $call->agent_id,
                'currency' => Organization::query()->whereKey($campaign->organization_id)->value('currency') ?? 'INR',
                'revenue_minor' => $revenue,
                'cost_minor' => $cost,
                'profit_minor' => $revenue - $cost,
                'credits_charged' => $creditsCharged,
                'revenue_rate_minor' => $call->revenue_rate_minor,
                'cost_per_minute_minor' => $call->cost_per_minute_minor,
            ]);
            DB::table('organization_call_slots')->where('call_id', $call->id)->update([
                'call_id' => null,
                'acquired_at' => null,
                'lease_expires_at' => null,
                'updated_at' => now(),
            ]);

            if ($campaign->status === 'stopped') {
                CampaignContact::query()->where('campaign_id', $campaign->id)->where('status', 'pending')->update([
                    'status' => 'cancelled',
                    'completed_at' => now(),
                    'updated_at' => now(),
                ]);
                $this->releaseCampaignResources($campaign);

                return;
            }

            if ($campaign->status === 'paused' && $failureReason === 'Insufficient wallet credits.') {
                return;
            }

            if ($campaign->status === 'failed') {
                $this->releaseCampaignResources($campaign);

                return;
            }

            if ($retryable && $campaign->status === 'running') {
                ProcessCampaignContact::dispatch($contact->id, $call->attempt_number + 1)
                    ->delay(now()->addSeconds((int) $campaign->retry_delay_seconds));
            }

            $hasPending = CampaignContact::query()->where('campaign_id', $campaign->id)
                ->whereIn('status', ['pending', 'dialing', 'in_progress'])
                ->exists();

            if (! $hasPending && in_array($campaign->status, ['queued', 'running'], true)) {
                $campaign->update(['status' => 'completed', 'completed_at' => now()]);
                $this->releaseCampaignResources($campaign);
            }
        });
    }

    private function availableSlot(Organization $organization): ?object
    {
        for ($slotNumber = 1; $slotNumber <= $organization->max_concurrent_calls; $slotNumber++) {
            DB::table('organization_call_slots')->insertOrIgnore([
                'id' => (string) Str::uuid(),
                'organization_id' => $organization->id,
                'slot_number' => $slotNumber,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        return DB::table('organization_call_slots')
            ->where('organization_id', $organization->id)
            ->where('slot_number', '<=', $organization->max_concurrent_calls)
            ->where(function ($query): void {
                $query->whereNull('call_id')->orWhere('lease_expires_at', '<=', now());
            })
            ->orderBy('slot_number')
            ->lockForUpdate()
            ->first();
    }

    private function releaseCampaignResources(Campaign $campaign): void
    {
        $hasInFlightCall = Call::query()->where('campaign_id', $campaign->id)
            ->whereIn('status', ['dialing', 'in_progress'])
            ->exists();

        if ($hasInFlightCall) {
            return;
        }

        DB::table('agent_campaign_locks')->where('campaign_id', $campaign->id)->delete();
        DB::table('active_campaign_numbers')->where('campaign_id', $campaign->id)->delete();
    }
}
