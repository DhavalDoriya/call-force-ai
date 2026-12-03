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
        $validated = $request->validate(['period' => ['sometimes', 'in:30d,90d,6m,12m']]);
        $timezone = (string) config('app.timezone');
        $now = CarbonImmutable::now($timezone);
        $startOfMonthUtc = $now->startOfMonth()->utc();
        $endOfTodayUtc = $now->endOfDay()->utc();
        $period = $validated['period'] ?? '12m';
        [$periodFrom, $periodTo] = $this->periodBounds($period, $now);
        $periodDurationSeconds = (int) $periodFrom->diffInSeconds($periodTo) + 1;
        $previousPeriodTo = $periodFrom->subSecond();
        $previousPeriodFrom = $previousPeriodTo->subSeconds($periodDurationSeconds - 1);
        $summary = [
            'organizations' => [
                'active' => Organization::query()->where('status', 'active')->count(),
                'inactive' => Organization::query()->where('status', 'inactive')->count(),
                'suspended' => Organization::query()->where('status', 'suspended')->count(),
            ],
            'active_agents' => Agent::query()->where('status', 'active')->count(),
            'calls_this_month' => Call::query()->whereBetween('started_at', [$startOfMonthUtc, $endOfTodayUtc])->count(),
            'period' => [
                'key' => $period,
                'from' => $periodFrom->toDateString(),
                'to' => $periodTo->toDateString(),
                'previous_from' => $previousPeriodFrom->toDateString(),
                'previous_to' => $previousPeriodTo->toDateString(),
            ],
            'calls_this_period' => Call::query()->whereBetween('started_at', [$periodFrom->utc(), $periodTo->utc()])->count(),
            'calls_previous_period' => Call::query()->whereBetween('started_at', [$previousPeriodFrom->utc(), $previousPeriodTo->utc()])->count(),
        ];

        if ($this->canViewFinance($request)) {
            $summary['finance_this_month'] = $finance->totalsForPeriod(
                $startOfMonthUtc->toDateTimeString(),
                $endOfTodayUtc->toDateTimeString(),
            );
            $summary['finance_this_period'] = $finance->totalsForPeriod(
                $periodFrom->utc()->toDateTimeString(),
                $periodTo->utc()->toDateTimeString(),
            );
            $summary['finance_previous_period'] = $finance->totalsForPeriod(
                $previousPeriodFrom->utc()->toDateTimeString(),
                $previousPeriodTo->utc()->toDateTimeString(),
            );
        }

        return response()->json(['data' => $summary]);
    }

    public function financeSeries(Request $request, CallFinanceService $finance): JsonResponse
    {
        abort_unless($this->canViewFinance($request), 403);

        $validated = $request->validate([
            'period' => ['sometimes', 'in:30d,90d,6m,12m'],
            'from' => ['sometimes', 'date'],
            'to' => ['sometimes', 'date', 'after_or_equal:from'],
        ]);
        $timezone = (string) config('app.timezone');
        $now = CarbonImmutable::now($timezone);
        $period = $validated['period'] ?? '12m';
        if (isset($validated['from']) || isset($validated['to'])) {
            $periodFrom = isset($validated['from'])
                ? CarbonImmutable::parse($validated['from'], $timezone)->startOfMonth()
                : $now->startOfMonth()->subMonths(11);
            $periodTo = isset($validated['to'])
                ? CarbonImmutable::parse($validated['to'], $timezone)->endOfDay()->setMicrosecond(0)
                : $now->endOfDay()->setMicrosecond(0);
            $granularity = 'month';
            $period = 'custom';
        } else {
            [$periodFrom, $periodTo] = $this->periodBounds($period, $now);
            $granularity = match ($period) {
                '30d' => 'day',
                '90d' => 'week',
                default => 'month',
            };
        }

        if ($periodFrom->gt($periodTo)) {
            return response()->json(['message' => 'The from date must be before the to date.'], 422);
        }
        $series = [];
        $bucketStart = $periodFrom;

        while ($bucketStart->lte($periodTo)) {
            $bucketEnd = match ($granularity) {
                'day' => $bucketStart->endOfDay()->setMicrosecond(0),
                'week' => $bucketStart->addDays(6)->endOfDay()->setMicrosecond(0),
                default => $bucketStart->endOfMonth()->setMicrosecond(0),
            };
            $bucketEnd = $bucketEnd->min($periodTo);
            $totals = $finance->totalsForPeriod(
                $bucketStart->utc()->toDateTimeString(),
                $bucketEnd->utc()->toDateTimeString(),
            );
            $series[] = [
                'month' => $bucketStart->format('Y-m'),
                'bucket' => $bucketStart->toDateString(),
                'granularity' => $granularity,
                ...$totals,
            ];
            $bucketStart = $bucketEnd->addSecond();
        }

        return response()->json(['data' => $series, 'meta' => ['period' => $period, 'granularity' => $granularity]]);
    }

    /** @return array{CarbonImmutable, CarbonImmutable} */
    private function periodBounds(string $period, CarbonImmutable $now): array
    {
        $to = $now->endOfDay()->setMicrosecond(0);
        $from = match ($period) {
            '30d' => $to->startOfDay()->subDays(29),
            '90d' => $to->startOfDay()->subDays(89),
            '6m' => $to->startOfMonth()->subMonths(5),
            default => $to->startOfMonth()->subMonths(11),
        };

        return [$from, $to];
    }

    private function canViewFinance(Request $request): bool
    {
        $role = strtolower(str_replace(' ', '_', (string) $request->user()?->role));

        return in_array($role, ['super_admin', 'finance'], true);
    }
}
