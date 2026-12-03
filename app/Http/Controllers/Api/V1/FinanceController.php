<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\FinanceFiltersRequest;
use App\Http\Resources\Api\V1\FinanceCallResource;
use App\Services\CallFinanceService;
use Illuminate\Http\JsonResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class FinanceController extends Controller
{
    public function calls(FinanceFiltersRequest $request, CallFinanceService $finance): JsonResponse
    {
        $filters = $request->validated();
        $query = $finance->query($filters)
            ->select([
                'ledger.id as entry_id',
                'ledger.call_id',
                'ledger.organization_id',
                'organizations.name as organization_name',
                'ledger.agent_id',
                'agents.name as agent_name',
                'calls.status',
                'calls.duration_seconds',
                'ledger.currency',
            ])
            ->selectRaw('ledger.revenue_minor + COALESCE(adjustments.revenue_delta_minor, 0) as revenue_minor')
            ->selectRaw('ledger.cost_minor + COALESCE(adjustments.cost_delta_minor, 0) as cost_minor')
            ->selectRaw('ledger.profit_minor + COALESCE(adjustments.revenue_delta_minor, 0) - COALESCE(adjustments.cost_delta_minor, 0) as profit_minor')
            ->addSelect([
                'ledger.credits_charged',
                'ledger.revenue_rate_minor',
                'ledger.cost_per_minute_minor',
                'calls.created_at as occurred_at',
            ])
            ->orderBy($this->financeSortColumn($filters['sort_by'] ?? 'occurred_at'), $filters['sort_dir'] ?? 'desc')
            ->orderBy('calls.id');
        $totals = $finance->totals($filters);
        $perPage = min(max((int) ($filters['per_page'] ?? 10), 1), 100);
        $entries = $query->paginate($perPage);

        return FinanceCallResource::collection($entries)
            ->additional(['summary' => $totals])
            ->response();
    }

    public function organizations(FinanceFiltersRequest $request, CallFinanceService $finance): JsonResponse
    {
        $filters = $request->validated();
        $perPage = min(max((int) ($filters['per_page'] ?? 10), 1), 100);
        $query = $finance->query($filters)
            ->select([
                'organizations.id as organization_id',
                'organizations.name as organization_name',
            ])
            ->selectRaw('SUM(ledger.revenue_minor + COALESCE(adjustments.revenue_delta_minor, 0)) as revenue_minor')
            ->selectRaw('SUM(ledger.cost_minor + COALESCE(adjustments.cost_delta_minor, 0)) as cost_minor')
            ->selectRaw('SUM(ledger.profit_minor + COALESCE(adjustments.revenue_delta_minor, 0) - COALESCE(adjustments.cost_delta_minor, 0)) as profit_minor')
            ->selectRaw('SUM(calls.duration_seconds) as duration_seconds')
            ->groupBy('organizations.id', 'organizations.name')
            ->orderBy($this->organizationSortColumn($filters['sort_by'] ?? 'organization_name'), $filters['sort_dir'] ?? 'asc')
            ->orderBy('organizations.id');
        $organizations = $query->paginate($perPage);

        $organizations->getCollection()->transform(function (object $organization): array {
            $revenue = (int) $organization->revenue_minor;
            $profit = (int) $organization->profit_minor;

            return [
                'organization_id' => $organization->organization_id,
                'organization_name' => $organization->organization_name,
                'revenue_minor' => $revenue,
                'cost_minor' => (int) $organization->cost_minor,
                'profit_minor' => $profit,
                'duration_seconds' => (int) $organization->duration_seconds,
                'minutes' => round(((int) $organization->duration_seconds) / 60, 2),
                'margin_percent' => $revenue === 0 ? null : round(($profit / $revenue) * 100, 2),
            ];
        });

        return response()->json([
            'data' => $organizations->items(),
            'meta' => [
                'current_page' => $organizations->currentPage(),
                'last_page' => $organizations->lastPage(),
                'per_page' => $organizations->perPage(),
                'total' => $organizations->total(),
            ],
        ]);
    }

    public function export(FinanceFiltersRequest $request, CallFinanceService $finance): StreamedResponse
    {
        $filters = $request->validated();
        $query = $finance->query($filters)
            ->select([
                'ledger.call_id',
                'organizations.name as organization_name',
                'agents.name as agent_name',
                'calls.status',
                'calls.duration_seconds',
                'ledger.currency',
            ])
            ->selectRaw('ledger.revenue_minor + COALESCE(adjustments.revenue_delta_minor, 0) as revenue_minor')
            ->selectRaw('ledger.cost_minor + COALESCE(adjustments.cost_delta_minor, 0) as cost_minor')
            ->selectRaw('ledger.profit_minor + COALESCE(adjustments.revenue_delta_minor, 0) - COALESCE(adjustments.cost_delta_minor, 0) as profit_minor')
            ->addSelect(['ledger.revenue_rate_minor', 'ledger.cost_per_minute_minor'])
            ->addSelect([
                'calls.created_at as occurred_at',
            ])
            ->orderBy($this->financeSortColumn($filters['sort_by'] ?? 'occurred_at'), $filters['sort_dir'] ?? 'desc')
            ->orderBy('calls.id');

        return response()->streamDownload(function () use ($query): void {
            $output = fopen('php://output', 'w');
            fputcsv($output, ['Call ID', 'Organization', 'Agent', 'Status', 'Minutes', 'Revenue per minute minor', 'Cost per minute minor', 'Currency', 'Revenue minor', 'Cost minor', 'Profit minor', 'Date']);

            foreach ($query->cursor() as $entry) {
                fputcsv($output, [
                    $entry->call_id,
                    $this->spreadsheetSafe($entry->organization_name),
                    $this->spreadsheetSafe($entry->agent_name),
                    $this->spreadsheetSafe($entry->status),
                    round(((int) $entry->duration_seconds) / 60, 2),
                    $entry->revenue_rate_minor,
                    $entry->cost_per_minute_minor,
                    $entry->currency,
                    $entry->revenue_minor,
                    $entry->cost_minor,
                    $entry->profit_minor,
                    $entry->occurred_at,
                ]);
            }

            fclose($output);
        }, 'finance-calls.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function financeSortColumn(string $sortBy): string
    {
        return match ($sortBy) {
            'revenue_minor' => 'revenue_minor',
            'cost_minor' => 'cost_minor',
            'profit_minor' => 'profit_minor',
            default => 'calls.created_at',
        };
    }

    private function organizationSortColumn(string $sortBy): string
    {
        return match ($sortBy) {
            'revenue_minor' => 'revenue_minor',
            'cost_minor' => 'cost_minor',
            'profit_minor' => 'profit_minor',
            default => 'organizations.name',
        };
    }

    private function spreadsheetSafe(string $value): string
    {
        return preg_match('/^[=+@\-]/', $value) === 1 ? "'{$value}" : $value;
    }
}
