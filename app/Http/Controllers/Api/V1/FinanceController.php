<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\FinanceCallResource;
use App\Services\CallFinanceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class FinanceController extends Controller
{
    public function calls(Request $request, CallFinanceService $finance): JsonResponse
    {
        $filters = $this->validatedFilters($request);
        $query = $finance->query($filters)
            ->select([
                'ledger.id as entry_id',
                'ledger.call_id',
                'ledger.organization_id',
                'organizations.name as organization_name',
                'ledger.agent_id',
                'agents.name as agent_name',
                'calls.status',
                'ledger.currency',
            ])
            ->selectRaw('ledger.revenue_minor + COALESCE(adjustments.revenue_delta_minor, 0) as revenue_minor')
            ->selectRaw('ledger.cost_minor + COALESCE(adjustments.cost_delta_minor, 0) as cost_minor')
            ->selectRaw('ledger.profit_minor + COALESCE(adjustments.revenue_delta_minor, 0) - COALESCE(adjustments.cost_delta_minor, 0) as profit_minor')
            ->addSelect([
                'ledger.credits_charged',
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

    public function organizations(Request $request, CallFinanceService $finance): JsonResponse
    {
        $filters = $this->validatedFilters($request);
        $perPage = min(max((int) ($filters['per_page'] ?? 10), 1), 100);
        $query = $finance->query($filters)
            ->select([
                'organizations.id as organization_id',
                'organizations.name as organization_name',
            ])
            ->selectRaw('SUM(ledger.revenue_minor + COALESCE(adjustments.revenue_delta_minor, 0)) as revenue_minor')
            ->selectRaw('SUM(ledger.cost_minor + COALESCE(adjustments.cost_delta_minor, 0)) as cost_minor')
            ->selectRaw('SUM(ledger.profit_minor + COALESCE(adjustments.revenue_delta_minor, 0) - COALESCE(adjustments.cost_delta_minor, 0)) as profit_minor')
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

    public function export(Request $request, CallFinanceService $finance): StreamedResponse
    {
        $filters = $this->validatedFilters($request);
        $query = $finance->query($filters)
            ->select([
                'ledger.call_id',
                'organizations.name as organization_name',
                'agents.name as agent_name',
                'calls.status',
                'ledger.currency',
            ])
            ->selectRaw('ledger.revenue_minor + COALESCE(adjustments.revenue_delta_minor, 0) as revenue_minor')
            ->selectRaw('ledger.cost_minor + COALESCE(adjustments.cost_delta_minor, 0) as cost_minor')
            ->selectRaw('ledger.profit_minor + COALESCE(adjustments.revenue_delta_minor, 0) - COALESCE(adjustments.cost_delta_minor, 0) as profit_minor')
            ->addSelect([
                'calls.created_at as occurred_at',
            ])
            ->orderBy($this->financeSortColumn($filters['sort_by'] ?? 'occurred_at'), $filters['sort_dir'] ?? 'desc')
            ->orderBy('calls.id');

        return response()->streamDownload(function () use ($query): void {
            $output = fopen('php://output', 'w');
            fputcsv($output, ['Call ID', 'Organization', 'Agent', 'Status', 'Currency', 'Revenue minor', 'Cost minor', 'Profit minor', 'Date']);

            foreach ($query->cursor() as $entry) {
                fputcsv($output, [
                    $entry->call_id,
                    $this->spreadsheetSafe($entry->organization_name),
                    $this->spreadsheetSafe($entry->agent_name),
                    $this->spreadsheetSafe($entry->status),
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

    /**
     * @return array<string, mixed>
     */
    private function validatedFilters(Request $request): array
    {
        return $request->validate([
            'organization_id' => ['sometimes', 'uuid', 'exists:organizations,id'],
            'agent_id' => ['sometimes', 'uuid', 'exists:agents,id'],
            'status' => ['sometimes', 'string', 'in:queued,dialing,in_progress,ended,declined,unanswered,failed,cancelled'],
            'from' => ['sometimes', 'date'],
            'to' => ['sometimes', 'date', 'after_or_equal:from'],
            'result' => ['sometimes', 'in:all,profit,loss'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'sort_by' => ['sometimes', 'in:occurred_at,revenue_minor,cost_minor,profit_minor,organization_name'],
            'sort_dir' => ['sometimes', 'in:asc,desc'],
        ]);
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
