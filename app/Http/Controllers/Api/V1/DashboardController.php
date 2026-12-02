<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Agent;
use App\Models\Call;
use App\Models\Organization;
use App\Services\CallFinanceService;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function summary(Request $request, CallFinanceService $finance): JsonResponse
    {
        $timezone = (string) config('app.timezone');
        $startOfMonthUtc = CarbonImmutable::now($timezone)->startOfMonth()->utc();
        $endOfTodayUtc = CarbonImmutable::now($timezone)->endOfDay()->utc();
        $summary = [
            'organizations' => [
                'active' => Organization::query()->where('status', 'active')->count(),
                'inactive' => Organization::query()->where('status', 'inactive')->count(),
                'suspended' => Organization::query()->where('status', 'suspended')->count(),
            ],
            'active_agents' => Agent::query()->where('status', 'active')->count(),
            'calls_this_month' => Call::query()->whereBetween('started_at', [$startOfMonthUtc, $endOfTodayUtc])->count(),
        ];

        if ($this->canViewFinance($request)) {
            $summary['finance_this_month'] = $finance->totalsForPeriod(
                $startOfMonthUtc->toDateTimeString(),
                $endOfTodayUtc->toDateTimeString(),
            );
        }

        return response()->json(['data' => $summary]);
    }

    public function financeSeries(Request $request, CallFinanceService $finance): JsonResponse
    {
        abort_unless($this->canViewFinance($request), 403);

        $validated = $request->validate([
            'from' => ['sometimes', 'date'],
            'to' => ['sometimes', 'date', 'after_or_equal:from'],
        ]);
        $timezone = (string) config('app.timezone');
        $currentMonth = CarbonImmutable::now($timezone)->startOfMonth();
        $fromMonth = isset($validated['from'])
            ? CarbonImmutable::parse($validated['from'], $timezone)->startOfMonth()
            : $currentMonth->subMonths(11);
        $toDate = isset($validated['to'])
            ? CarbonImmutable::parse($validated['to'], $timezone)->endOfDay()
            : CarbonImmutable::now($timezone);

        if ($fromMonth->gt($toDate)) {
            return response()->json(['message' => 'The from date must be before the to date.'], 422);
        }

        $series = [];
        $month = $fromMonth;

        while ($month->lte($toDate)) {
            $periodEnd = $month->endOfMonth()->min($toDate);
            $totals = $finance->totalsForPeriod(
                $month->startOfMonth()->utc()->toDateTimeString(),
                $periodEnd->utc()->toDateTimeString(),
            );
            $series[] = ['month' => $month->format('Y-m'), ...$totals];
            $month = $month->addMonth();
        }

        return response()->json(['data' => $series]);
    }

    private function canViewFinance(Request $request): bool
    {
        $role = strtolower(str_replace(' ', '_', (string) $request->user()?->role));

        return in_array($role, ['super_admin', 'finance'], true);
    }
}
