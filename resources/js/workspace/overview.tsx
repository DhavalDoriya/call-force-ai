import * as React from 'react';
import {
    Ban,
    Building2,
    CalendarDays,
    ChartNoAxesCombined,
    CircleDollarSign,
    Layers3,
    Minus,
    PauseCircle,
    PhoneCall,
    RefreshCw,
    TrendingDown,
    TrendingUp,
    UsersRound,
    type LucideIcon,
} from 'lucide-react';
import * as Common from './components';
import type { SectionProps } from './types';
import type { DashboardSummary } from '../types/business';
import { dashboardApi } from '../features/dashboard/api';
import type { FinanceSeriesPoint } from '../types/business';

type Period = DashboardSummary['period']['key'];
type Trend = { current: number; previous: number; lowerIsBetter?: boolean };
type MetricCardProps = {
    label: string;
    value: string;
    Icon: LucideIcon;
    detail?: string;
    trend?: Trend;
    sparkline?: number[];
};

const periods: Array<{ value: Period; label: string }> = [
    { value: '30d', label: 'Last 30 days' },
    { value: '90d', label: 'Last 90 days' },
    { value: '6m', label: 'Last 6 months' },
    { value: '12m', label: 'Last 12 months' },
];

const numberFormat = new Intl.NumberFormat();

export function OverviewPage({ user }: SectionProps) {
    const [summary, setSummary] = React.useState<DashboardSummary | null>(null);
    const [series, setSeries] = React.useState<FinanceSeriesPoint[]>([]);
    const [period, setPeriod] = React.useState<Period>('12m');
    const [refreshVersion, setRefreshVersion] = React.useState(0);
    const [busy, setBusy] = React.useState(true);
    const [error, setError] = React.useState('');
    const requestId = React.useRef(0);
    const canViewFinance = user.account_type === 'staff' && (user.role === 'super_admin' || user.role === 'finance');

    React.useEffect(() => {
        let mounted = true;
        const request = ++requestId.current;

        const load = async (): Promise<void> => {
            setBusy(true);
            setError('');

            try {
                const summaryRequest = dashboardApi.summary(period);
                const chartRequest = canViewFinance ? dashboardApi.financeSeries({ period }) : Promise.resolve(null);
                const [summaryResult, chartResult] = await Promise.all([summaryRequest, chartRequest]);

                if (mounted && request === requestId.current) {
                    setSummary(summaryResult.data);
                    setSeries(chartResult?.data ?? []);
                }
            } catch (reason) {
                if (mounted && request === requestId.current) {
                    setError(Common.message(reason));
                }
            } finally {
                if (mounted && request === requestId.current) {
                    setBusy(false);
                }
            }
        };

        void load();

        return () => {
            mounted = false;
            requestId.current += 1;
        };
    }, [period, refreshVersion, canViewFinance]);

    const finance = summary?.finance_this_period;
    const previousFinance = summary?.finance_previous_period;
    const revenueValues = series.map((point) => point.revenue_minor);
    const costValues = series.map((point) => point.cost_minor);
    const profitValues = series.map((point) => point.profit_minor);
    const cards: MetricCardProps[] = summary ? [
        { label: 'Calls this period', value: numberFormat.format(summary.calls_this_period), Icon: PhoneCall, trend: { current: summary.calls_this_period, previous: summary.calls_previous_period } },
        ...(finance ? [
            { label: 'Revenue this period', value: Common.money(finance.revenue_minor), Icon: CircleDollarSign, trend: { current: finance.revenue_minor, previous: previousFinance?.revenue_minor ?? 0 }, sparkline: revenueValues },
            { label: 'Cost this period', value: Common.money(finance.cost_minor), Icon: Layers3, trend: { current: finance.cost_minor, previous: previousFinance?.cost_minor ?? 0, lowerIsBetter: true }, sparkline: costValues },
            { label: 'Profit this period', value: Common.money(finance.profit_minor), Icon: ChartNoAxesCombined, trend: { current: finance.profit_minor, previous: previousFinance?.profit_minor ?? 0 }, sparkline: profitValues },
        ] : []),
    ] : [];

    return <div className="cf-overview">
        <Common.Heading
            action={<div className="cf-overview-controls"><label><span className="sr-only">Dashboard period</span><CalendarDays aria-hidden="true" size={16}/><Common.Select aria-label="Dashboard period" className="cf-overview-period" onValueChange={(value) => setPeriod(value as Period)} value={period}>{periods.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</Common.Select></label><button aria-label="Refresh dashboard" className="cf-button cf-button--secondary cf-overview-refresh" disabled={busy} onClick={() => setRefreshVersion((version) => version + 1)} type="button"><RefreshCw aria-hidden="true" size={16}/><span>{busy ? 'Refreshing…' : 'Refresh'}</span></button></div>}
            detail="Current platform activity and finance performance."
            title="Overview"
            icon="overview"
        />
        <Common.ErrorText error={error}/>
        {busy && !summary ? <Common.Loading busy empty={false}/> : summary ? <>
            <div aria-busy={busy} className={`cf-overview-content ${busy ? 'is-refreshing' : ''}`}>
                <section aria-label="Key performance indicators" className={`cf-kpi-grid${finance ? ' has-finance' : ' is-call-only'}`}>
                    {cards.map((card) => <MetricCard key={card.label} {...card}/>)}
                </section>
                <div className={`cf-overview-main-grid${finance ? '' : ' is-platform-only'}`}>
                    {finance && <section aria-label="Financial performance" className="cf-overview-performance">
                        <div className="cf-overview-performance__heading"><Common.Icon name="finance" size={17}/><h3>Financial performance</h3></div>
                        <FinanceChart period={period} points={series}/>
                        <div className="cf-overview-finance-context">
                            <ProfitMargin totals={finance}/>
                            <KeyInsight current={finance} previous={previousFinance} period={period}/>
                        </div>
                    </section>}
                    <PlatformOverview summary={summary}/>
                </div>
            </div>
        </> : !error ? <div className="cf-overview-empty"><Common.Icon name="alert" size={18}/>Dashboard data is not available right now.</div> : null}
    </div>;
}

function MetricCard({ label, value, Icon, detail, trend, sparkline }: MetricCardProps) {
    const comparison = trend ? trendComparison(trend.current, trend.previous, trend.lowerIsBetter ?? false) : null;

    return <article className="cf-kpi">
        <span aria-hidden="true" className="cf-kpi__icon"><Icon size={17}/></span>
        {sparkline && <Sparkline values={sparkline}/>}
        <p className="cf-kpi__label">{label}</p>
        <p className={`cf-kpi__value ${label.startsWith('Profit') && trend && trend.current < 0 ? 'is-negative' : ''}`}>{value}</p>
        {comparison ? <div className={`cf-kpi__trend is-${comparison.tone}`}><span aria-hidden="true">{comparison.tone === 'neutral' ? <Minus size={13}/> : comparison.direction === 'up' ? <TrendingUp size={13}/> : <TrendingDown size={13}/>}</span><strong>{comparison.label}</strong><span>vs previous period</span></div> : <p className="cf-kpi__detail">{detail}</p>}
    </article>;
}

function Sparkline({ values }: { values: number[] }) {
    if (values.length < 2) return null;

    const min = Math.min(...values, 0);
    const max = Math.max(...values, 1);
    const range = Math.max(1, max - min);
    const points = values.map((value, index) => `${(index / (values.length - 1)) * 100},${92 - ((value - min) / range) * 78}`).join(' ');

    return <svg aria-hidden="true" className="cf-kpi__sparkline" preserveAspectRatio="none" viewBox="0 0 100 100"><polyline fill="none" points={points} vectorEffect="non-scaling-stroke"/></svg>;
}

function trendComparison(current: number, previous: number, lowerIsBetter: boolean): { label: string; tone: 'positive' | 'negative' | 'neutral'; direction: 'up' | 'down' } {
    if (previous === 0) {
        if (current === 0) return { label: 'No change', tone: 'neutral', direction: 'up' };

        return { label: 'New activity', tone: lowerIsBetter ? 'negative' : 'positive', direction: 'up' };
    }

    const difference = current - previous;
    if (difference === 0) return { label: '0%', tone: 'neutral', direction: 'up' };

    const percentage = Math.round(Math.abs(difference / Math.abs(previous)) * 100);
    const direction = difference > 0 ? 'up' : 'down';
    const favorable = lowerIsBetter ? difference < 0 : difference > 0;

    return { label: `${direction === 'up' ? '+' : '−'}${percentage}%`, tone: favorable ? 'positive' : 'negative', direction };
}

export function FinanceChart({ points, period = '12m' }: { points: FinanceSeriesPoint[]; period?: Period }) {
    const [activeIndex, setActiveIndex] = React.useState(Math.max(0, points.length - 1));
    React.useEffect(() => setActiveIndex(Math.max(0, points.length - 1)), [points]);

    const width = 1000;
    const height = 320;
    const left = 66;
    const right = 990;
    const top = 20;
    const bottom = 270;
    const rawMaximum = Math.max(0, ...points.flatMap((point) => [point.revenue_minor, point.cost_minor]));
    const rawTick = Math.max(rawMaximum / 4, 1);
    const tickScale = 10 ** Math.floor(Math.log10(rawTick));
    const tickUnit = rawTick / tickScale;
    const tickStep = (tickUnit <= 1 ? 1 : tickUnit <= 2 ? 2 : tickUnit <= 5 ? 5 : 10) * tickScale;
    const maximum = Math.max(tickStep * 4, 1);
    const x = (index: number): number => points.length === 1 ? (left + right) / 2 : left + (index / (points.length - 1)) * (right - left);
    const y = (value: number): number => bottom - (Math.max(0, value) / maximum) * (bottom - top);
    const coordinates = (field: 'revenue_minor' | 'cost_minor') => points.map((point, index) => ({ x: x(index), y: y(point[field]) }));
    const revenueCoordinates = coordinates('revenue_minor');
    const costCoordinates = coordinates('cost_minor');
    const revenuePath = smoothPath(revenueCoordinates);
    const costPath = smoothPath(costCoordinates);
    const visibleLabelStep = Math.max(1, Math.ceil(points.length / 7));
    const empty = points.every((point) => point.revenue_minor === 0 && point.cost_minor === 0);
    const activePoint = points[activeIndex];

    return <section aria-label="Revenue and cost chart" className="cf-chart">
        <div className="cf-chart__heading"><div><ChartNoAxesCombined aria-hidden="true" size={17}/><div><h3>Revenue vs cost</h3><p>{periodLabel(period)}</p></div></div><div className="cf-chart__legend"><span><i className="cf-chart__swatch is-revenue"/>Revenue</span><span><i className="cf-chart__swatch is-cost"/>Cost</span></div></div>
        {empty ? <div className="cf-chart__empty"><ChartNoAxesCombined aria-hidden="true" size={20}/><span>No financial activity in this period.</span></div> : <>
            <div aria-live="polite" className="cf-chart__tooltip" role="status">
                <strong>{bucketLabel(activePoint)}</strong>
                <span><i className="cf-chart__swatch is-revenue"/>Revenue <b>{Common.money(activePoint.revenue_minor)}</b></span>
                <span><i className="cf-chart__swatch is-cost"/>Cost <b>{Common.money(activePoint.cost_minor)}</b></span>
                <span className={activePoint.profit_minor < 0 ? 'is-negative' : 'is-positive'}>Profit <b>{Common.money(activePoint.profit_minor)}</b></span>
            </div>
            <div className="cf-chart__plot-wrap">
                <svg aria-label={`${periodLabel(period)} revenue and cost line chart. Focus or hover a data point to inspect values.`} className="cf-chart__plot" role="group" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
                    {[0, 1, 2, 3, 4].map((tick) => {
                        const value = tickStep * tick;
                        const yPosition = y(value);

                        return <g key={tick}><line x1={left} x2={right} y1={yPosition} y2={yPosition} stroke="#e5e7eb" strokeWidth="1" vectorEffect="non-scaling-stroke"/><text className="cf-chart__y-label" dominantBaseline="middle" textAnchor="end" x={left - 10} y={yPosition}>{axisMoney(value)}</text></g>;
                    })}
                    {activePoint && <line className="cf-chart__crosshair" x1={x(activeIndex)} x2={x(activeIndex)} y1={top} y2={bottom} vectorEffect="non-scaling-stroke"/>}
                    <path d={revenuePath} fill="none" stroke="#cc3f00" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
                    <path d={costPath} fill="none" stroke="#6b7280" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
                    {points.map((point, index) => {
                        const cellLeft = index === 0 ? left : (x(index - 1) + x(index)) / 2;
                        const cellRight = index === points.length - 1 ? right : (x(index) + x(index + 1)) / 2;

                        return <g aria-label={`${bucketLabel(point)}: Revenue ${Common.money(point.revenue_minor)}, cost ${Common.money(point.cost_minor)}, profit ${Common.money(point.profit_minor)}. Hover or focus to show details.`} className={`cf-chart__point${index === activeIndex ? ' is-active' : ''}`} key={point.bucket} onFocus={() => setActiveIndex(index)} onMouseEnter={() => setActiveIndex(index)} role="button" tabIndex={0}>
                            <rect className="cf-chart__hit-target" height={bottom - top} width={Math.max(cellRight - cellLeft, 2)} x={cellLeft} y={top}/>
                            <circle className="cf-chart__point-revenue" cx={x(index)} cy={y(point.revenue_minor)} r={index === activeIndex ? 4.5 : 3.5}/>
                            <circle className="cf-chart__point-cost" cx={x(index)} cy={y(point.cost_minor)} r={index === activeIndex ? 4.5 : 3.5}/>
                        </g>;
                    })}
                </svg>
                <div className={`cf-chart__axis is-${points.length > 14 ? 'dense' : 'normal'}`}>{points.map((point, index) => index % visibleLabelStep === 0 || index === points.length - 1 ? <span key={point.bucket}>{bucketLabel(point)}</span> : <span aria-hidden="true" key={point.bucket}/>)}</div>
            </div>
        </>}
    </section>;
}

function smoothPath(points: Array<{ x: number; y: number }>): string {
    if (points.length === 0) return '';

    return points.reduce((path, point, index) => {
        if (index === 0) return `M ${point.x},${point.y}`;

        const beforePrevious = points[Math.max(0, index - 2)];
        const previous = points[index - 1];
        const next = points[index + 1] ?? point;
        const firstControl = {
            x: previous.x + (point.x - beforePrevious.x) / 6,
            y: previous.y + (point.y - beforePrevious.y) / 6,
        };
        const secondControl = {
            x: point.x - (next.x - previous.x) / 6,
            y: point.y - (next.y - previous.y) / 6,
        };

        return `${path} C ${firstControl.x},${firstControl.y} ${secondControl.x},${secondControl.y} ${point.x},${point.y}`;
    }, '');
}

function axisMoney(value: number): string {
    return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value / 100);
}

function bucketLabel(point: FinanceSeriesPoint): string {
    const date = new Date(`${point.bucket}T00:00:00`);
    const options: Intl.DateTimeFormatOptions = point.granularity === 'month'
        ? { month: 'short' }
        : { month: 'short', day: 'numeric' };

    return date.toLocaleDateString(undefined, options);
}

function ProfitMargin({ totals }: { totals: NonNullable<DashboardSummary['finance_this_period']> }) {
    const margin = totals.revenue_minor > 0
        ? new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 }).format(totals.profit_minor / totals.revenue_minor)
        : '—';

    return <div className="cf-overview-profit-margin">
        <span className="cf-overview-profit-margin__label">Profit margin</span>
        <strong className={totals.profit_minor < 0 ? 'is-negative' : ''}>{margin}</strong>
    </div>;
}

function PlatformOverview({ summary }: { summary: DashboardSummary }) {
    const organizations = [
        { label: 'Active', count: summary.organizations.active, Icon: Building2, tone: 'active' },
        { label: 'Inactive', count: summary.organizations.inactive, Icon: Ban, tone: 'inactive' },
        { label: 'Suspended', count: summary.organizations.suspended, Icon: PauseCircle, tone: 'suspended' },
    ];
    const totalOrganizations = organizations.reduce((total, organization) => total + organization.count, 0);

    return <aside aria-labelledby="cf-platform-overview-title" className="cf-overview-platform">
        <h3 id="cf-platform-overview-title"><Building2 aria-hidden="true" size={17}/>Platform overview</h3>
        <div className="cf-overview-platform__total">
            <span>Total organizations</span>
            <strong>{numberFormat.format(totalOrganizations)}</strong>
        </div>
        <div aria-label={`${numberFormat.format(totalOrganizations)} organizations by status`} className="cf-overview-platform__bar" role="img">
            {organizations.map((organization) => <span aria-hidden="true" className={`is-${organization.tone}`} key={organization.label} style={{ width: `${totalOrganizations > 0 ? (organization.count / totalOrganizations) * 100 : 0}%` }} />)}
        </div>
        <ul className="cf-overview-platform__statuses">
            {organizations.map(({ label, count, Icon, tone }) => <li key={label}>
                <span className={`cf-overview-platform__status-icon is-${tone}`}><Icon aria-hidden="true" size={15}/></span>
                <span>{label}</span>
                <strong>{numberFormat.format(count)}</strong>
            </li>)}
        </ul>
        <div className="cf-overview-platform__agents">
            <span className="cf-overview-platform__status-icon"><UsersRound aria-hidden="true" size={15}/></span>
            <span>Active agents</span>
            <strong>{numberFormat.format(summary.active_agents)}</strong>
        </div>
    </aside>;
}

function KeyInsight({ current, previous, period }: { current: NonNullable<DashboardSummary['finance_this_period']>; previous?: DashboardSummary['finance_previous_period']; period: Period }) {
    let insight = `No billed activity was recorded during ${periodLabel(period).toLocaleLowerCase()}.`;

    if (current.revenue_minor || current.cost_minor) {
        if (current.profit_minor < 0) {
            insight = `Costs exceeded revenue by ${Common.money(Math.abs(current.profit_minor))} during ${periodLabel(period).toLocaleLowerCase()}.`;
        } else if (previous && current.revenue_minor > previous.revenue_minor && current.cost_minor <= previous.cost_minor) {
            insight = 'Revenue increased while costs stayed level or fell compared with the previous period.';
        } else if (previous && current.cost_minor > previous.cost_minor && current.revenue_minor <= previous.revenue_minor) {
            insight = 'Costs increased while revenue stayed level or fell compared with the previous period.';
        } else {
            insight = `Revenue was ${Common.money(current.revenue_minor)} and costs were ${Common.money(current.cost_minor)} during ${periodLabel(period).toLocaleLowerCase()}.`;
        }
    }

    return <aside className="cf-overview-insight"><div className="cf-overview-panel-heading"><ChartNoAxesCombined aria-hidden="true" size={16}/><h3>Key insight</h3></div><p>{insight}</p></aside>;
}

function periodLabel(period: Period): string {
    return periods.find((item) => item.value === period)?.label ?? 'Last 12 months';
}
