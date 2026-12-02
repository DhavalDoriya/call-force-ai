import * as React from 'react';
import * as Common from './components';
import type { SectionProps } from './types';
import type { DashboardSummary } from '../lib/console';
import type { FinanceSeriesPoint } from '../lib/workspace';
import { workspaceApi } from '../lib/workspace';

export function OverviewPage({ user }: SectionProps) {
    const [summary, setSummary] = React.useState<DashboardSummary | null>(null);
    const [series, setSeries] = React.useState<FinanceSeriesPoint[]>([]);
    const [busy, setBusy] = React.useState(true);
    const [error, setError] = React.useState('');
    React.useEffect(() => {
        let mounted = true;
        const load = async () => {
            setBusy(true); setError('');
            try {
                const result = await workspaceApi.dashboard();
                if (mounted) setSummary(result.data);
                if (user.account_type === 'staff' && (user.role === 'super_admin' || user.role === 'finance')) {
                    const chart = await workspaceApi.financeSeries();
                    if (mounted) setSeries(chart.data);
                }
            } catch (reason) { if (mounted) setError(Common.message(reason)); }
            finally { if (mounted) setBusy(false); }
        };
        void load(); return () => { mounted = false; };
    }, [user]);
    const cards = summary ? [
        ['Active organizations', summary.organizations.active], ['Inactive organizations', summary.organizations.inactive],
        ...(summary.organizations.suspended > 0 ? [['Suspended organizations', summary.organizations.suspended]] : []),
        ['Active agents', summary.active_agents], ['Calls this month', summary.calls_this_month],
        ...(summary.finance_this_month ? [['Revenue this month', Common.money(summary.finance_this_month.revenue_minor)], ['Cost this month', Common.money(summary.finance_this_month.cost_minor)], ['Profit this month', Common.money(summary.finance_this_month.profit_minor)]] : []),
    ] : [];
    return <><Common.Heading title="Overview" detail="Current platform activity and finance performance."/><Common.ErrorText error={error}/>{busy ? <Common.Loading busy empty={false}/> : <>
        <div className="cf-kpi-grid">{cards.map(([label, value], index) => <article className="cf-kpi" key={String(label)}><span className="cf-kpi__index">{String(index + 1).padStart(2, '0')}</span><p className="cf-kpi__label">{label}</p><p className="cf-kpi__value">{typeof value === 'number' ? new Intl.NumberFormat().format(value) : value}</p></article>)}</div>
        {series.length > 0 && <FinanceChart points={series}/>}
    </>}</>;
}

export function FinanceChart({ points }: { points: FinanceSeriesPoint[] }) {
    const maximum = Math.max(1, ...points.flatMap((point) => [point.revenue_minor, point.cost_minor]));
    const line = (field: 'revenue_minor' | 'cost_minor') => points.map((point, index) => `${(index / Math.max(1, points.length - 1)) * 100},${100 - (point[field] / maximum) * 90}`).join(' ');
    return <section aria-label="Revenue and cost chart" className="cf-chart"><div className="cf-chart__heading"><div><h3>Revenue vs cost</h3><p>Last 12 months</p></div><div className="cf-chart__legend"><span><i className="cf-chart__swatch is-revenue"/>Revenue</span><span><i className="cf-chart__swatch is-cost"/>Cost</span></div></div><svg aria-label="Monthly revenue and cost line chart" className="cf-chart__plot" role="img" viewBox="0 0 100 100" preserveAspectRatio="none">{[20, 50, 80].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="#e1e1e1" strokeWidth="0.5" vectorEffect="non-scaling-stroke"/>)}<polyline fill="none" points={line('revenue_minor')} stroke="#FF4F00" strokeWidth="2" vectorEffect="non-scaling-stroke"/><polyline fill="none" points={line('cost_minor')} stroke="#202020" strokeWidth="1.6" vectorEffect="non-scaling-stroke"/></svg><div className="cf-chart__months">{points.map((point) => <span key={point.month}>{new Date(`${point.month}-01T00:00:00`).toLocaleDateString(undefined, { month: 'short' })}</span>)}</div></section>;
}
