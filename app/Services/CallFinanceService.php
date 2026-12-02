<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

class CallFinanceService
{
    /**
     * @param  array<string, mixed>  $filters
     */
    public function query(array $filters = []): Builder
    {
        $query = DB::table('call_ledger_entries as ledger')
            ->join('calls', 'calls.id', '=', 'ledger.call_id')
            ->join('organizations', 'organizations.id', '=', 'ledger.organization_id')
            ->join('agents', 'agents.id', '=', 'ledger.agent_id')
            ->leftJoinSub(
                DB::table('financial_adjustments')
                    ->where('target_type', 'call_ledger_entry')
                    ->select('target_id')
                    ->selectRaw('SUM(revenue_delta_minor) as revenue_delta_minor')
                    ->selectRaw('SUM(cost_delta_minor) as cost_delta_minor')
                    ->groupBy('target_id'),
                'adjustments',
                'adjustments.target_id',
                '=',
                'ledger.id',
            );

        if (isset($filters['organization_id'])) {
            $query->where('ledger.organization_id', $filters['organization_id']);
        }

        if (isset($filters['agent_id'])) {
            $query->where('ledger.agent_id', $filters['agent_id']);
        }

        if (isset($filters['status'])) {
            $query->where('calls.status', $filters['status']);
        }

        if (isset($filters['from'])) {
            $fromUtc = CarbonImmutable::parse($filters['from'], (string) config('app.timezone'))->startOfDay()->utc();
            $query->where('calls.created_at', '>=', $fromUtc->toDateTimeString());
        }

        if (isset($filters['to'])) {
            $toUtc = CarbonImmutable::parse($filters['to'], (string) config('app.timezone'))->endOfDay()->utc();
            $query->where('calls.created_at', '<=', $toUtc->toDateTimeString());
        }

        if (($filters['result'] ?? 'all') === 'profit') {
            $query->whereRaw('(ledger.revenue_minor + COALESCE(adjustments.revenue_delta_minor, 0) - ledger.cost_minor - COALESCE(adjustments.cost_delta_minor, 0)) > 0');
        } elseif (($filters['result'] ?? 'all') === 'loss') {
            $query->whereRaw('(ledger.revenue_minor + COALESCE(adjustments.revenue_delta_minor, 0) - ledger.cost_minor - COALESCE(adjustments.cost_delta_minor, 0)) < 0');
        }

        return $query;
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array{revenue_minor: int, cost_minor: int, profit_minor: int}
     */
    public function totals(array $filters = []): array
    {
        $totals = $this->query($filters)
            ->selectRaw('COALESCE(SUM(ledger.revenue_minor + COALESCE(adjustments.revenue_delta_minor, 0)), 0) as revenue_minor')
            ->selectRaw('COALESCE(SUM(ledger.cost_minor + COALESCE(adjustments.cost_delta_minor, 0)), 0) as cost_minor')
            ->first();

        $revenue = (int) $totals->revenue_minor;
        $cost = (int) $totals->cost_minor;

        return [
            'revenue_minor' => $revenue,
            'cost_minor' => $cost,
            'profit_minor' => $revenue - $cost,
        ];
    }

    /**
     * @return array{revenue_minor: int, cost_minor: int, profit_minor: int}
     */
    public function totalsForPeriod(string $fromUtc, string $toUtc): array
    {
        $totals = DB::table('call_ledger_entries as ledger')
            ->leftJoinSub(
                DB::table('financial_adjustments')
                    ->where('target_type', 'call_ledger_entry')
                    ->select('target_id')
                    ->selectRaw('SUM(revenue_delta_minor) as revenue_delta_minor')
                    ->selectRaw('SUM(cost_delta_minor) as cost_delta_minor')
                    ->groupBy('target_id'),
                'adjustments',
                'adjustments.target_id',
                '=',
                'ledger.id',
            )
            ->whereBetween('ledger.created_at', [$fromUtc, $toUtc])
            ->selectRaw('COALESCE(SUM(ledger.revenue_minor + COALESCE(adjustments.revenue_delta_minor, 0)), 0) as revenue_minor')
            ->selectRaw('COALESCE(SUM(ledger.cost_minor + COALESCE(adjustments.cost_delta_minor, 0)), 0) as cost_minor')
            ->first();

        $revenue = (int) $totals->revenue_minor;
        $cost = (int) $totals->cost_minor;

        return [
            'revenue_minor' => $revenue,
            'cost_minor' => $cost,
            'profit_minor' => $revenue - $cost,
        ];
    }
}
