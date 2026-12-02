<?php

namespace App\Observers;

use App\Models\Agent;
use App\Models\AuditLog;
use App\Models\Campaign;
use App\Models\FinancialAdjustment;
use App\Models\Organization;
use App\Models\OrganizationInvitation;
use App\Models\OrganizationUser;
use App\Models\Package;
use App\Models\PaymentGatewaySetting;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;

class AuditEventObserver
{
    /** @var array<class-string<Model>, array<int, string>> */
    private const TRACKED_FIELDS = [
        Organization::class => ['code', 'name', 'email', 'phone', 'status', 'sms_enabled', 'call_transfer_enabled', 'caller_memory_enabled', 'currency', 'max_concurrent_calls'],
        Agent::class => ['organization_id', 'code', 'name', 'phone_e164', 'voice_provider', 'voice_id', 'voice_name', 'languages', 'call_direction', 'call_type', 'status', 'caller_memory_enabled', 'call_transfer_enabled', 'transfer_phone_e164'],
        Package::class => ['code', 'name', 'description', 'price_minor', 'currency', 'credits', 'validity_days', 'status', 'sort_order'],
        PaymentGatewaySetting::class => ['provider', 'environment', 'publishable_key', 'key_last_four', 'is_active'],
        Campaign::class => ['organization_id', 'agent_id', 'name', 'status', 'contact_count'],
        FinancialAdjustment::class => ['organization_id', 'created_by', 'target_type', 'target_id', 'adjustment_type', 'reverses_adjustment_id', 'currency', 'credits_delta', 'revenue_delta_minor', 'cost_delta_minor', 'reason'],
        OrganizationInvitation::class => ['organization_id', 'invited_by', 'email', 'role', 'expires_at', 'accepted_at', 'revoked_at'],
        OrganizationUser::class => ['organization_id', 'user_id', 'role', 'status'],
    ];

    public function created(Model $model): void
    {
        $this->record($model, 'created', [], $this->snapshot($model, array_keys($model->getAttributes())));
    }

    public function updated(Model $model): void
    {
        $fields = array_intersect(array_keys($model->getChanges()), $this->fields($model));
        if ($fields === []) {
            return;
        }

        $oldValues = [];
        $newValues = [];
        foreach ($fields as $field) {
            $oldValues[$field] = $model->getRawOriginal($field);
            $newValues[$field] = $model->getAttribute($field);
        }

        $this->record($model, 'updated', $oldValues, $newValues);
    }

    public function deleted(Model $model): void
    {
        $this->record($model, 'deleted', $this->snapshot($model, $this->fields($model)), []);
    }

    /** @param array<string, mixed> $oldValues
     * @param  array<string, mixed>  $newValues
     */
    private function record(Model $model, string $event, array $oldValues, array $newValues): void
    {
        $request = app()->bound('request') ? request() : null;

        AuditLog::query()->create([
            'user_id' => Auth::id(),
            'action' => strtolower(class_basename($model)).'.'.$event,
            'entity_type' => $model::class,
            'entity_id' => $model->getKey(),
            'old_values' => $oldValues === [] ? null : $oldValues,
            'new_values' => $newValues === [] ? null : $newValues,
            'ip_address' => $request?->ip(),
            'user_agent' => $request?->userAgent(),
        ]);
    }

    /** @return array<int, string> */
    private function fields(Model $model): array
    {
        return self::TRACKED_FIELDS[$model::class] ?? [];
    }

    /** @param array<int, string> $fields
     * @return array<string, mixed>
     */
    private function snapshot(Model $model, array $fields): array
    {
        return collect(array_intersect($fields, $this->fields($model)))
            ->mapWithKeys(fn (string $field): array => [$field => $model->getAttribute($field)])
            ->all();
    }
}
