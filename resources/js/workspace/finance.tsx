import * as React from 'react';
import * as Common from './components';
import type { FinanceCall } from '../lib/console';
import { workspaceApi, type FinanceOrganization, type FinancialAdjustment } from '../lib/workspace';
import type { SectionProps } from './types';

export function FinancePage({ user, notify }: SectionProps) {
    const [filters, setFilters] = React.useState<Record<string, string>>({ organization_id: '', agent_id: '', status: '', from: '', to: '', result: '' });
    const [calls, setCalls] = React.useState<FinanceCall[]>([]);
    const [organizations, setOrganizations] = React.useState<FinanceOrganization[]>([]);
    const [error, setError] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const [page, setPage] = React.useState(1);
    const [lastPage, setLastPage] = React.useState(1);
    const [perPage, setPerPage] = React.useState(10);
    const [organizationPage, setOrganizationPage] = React.useState(1);
    const [organizationLastPage, setOrganizationLastPage] = React.useState(1);
    const [organizationPerPage, setOrganizationPerPage] = React.useState(10);
    const [adjustments, setAdjustments] = React.useState<FinancialAdjustment[]>([]);
    const [adjustmentPage, setAdjustmentPage] = React.useState(1);
    const [adjustmentLastPage, setAdjustmentLastPage] = React.useState(1);
    const [adjustmentPerPage, setAdjustmentPerPage] = React.useState(10);
    const [adjustmentOpen, setAdjustmentOpen] = React.useState(false);
    const [confirmAdjustment, setConfirmAdjustment] = React.useState(false);
    const [adjustmentForm, setAdjustmentForm] = React.useState({ target_type: 'call_ledger_entry', target_id: '', credits_delta: '', revenue_delta_minor: '', cost_delta_minor: '', reason: '' });
    const [view, setView] = React.useState<'calls' | 'organizations'>('calls');
    const load = React.useCallback(async (pageNo = 1, organizationPageNo = 1, adjustmentPageNo = 1) => {
        setBusy(true);
        setError('');
        try {
            const [callRows, orgRows, adjustmentRows] = await Promise.all([
                workspaceApi.financeCalls({ ...filters, page: pageNo, per_page: perPage }),
                workspaceApi.financeOrganizations({ ...filters, page: organizationPageNo, per_page: organizationPerPage }),
                workspaceApi.financialAdjustments(adjustmentPageNo, adjustmentPerPage),
            ]);
            setCalls(callRows.data);
            setOrganizations(orgRows.data);
            setAdjustments(adjustmentRows.data);
            setAdjustmentPage(adjustmentRows.meta?.current_page ?? adjustmentPageNo);
            setAdjustmentLastPage(adjustmentRows.meta?.last_page ?? 1);
            setPage(callRows.meta?.current_page ?? pageNo);
            setLastPage(callRows.meta?.last_page ?? 1);
            setOrganizationPage(orgRows.meta?.current_page ?? organizationPageNo);
            setOrganizationLastPage(orgRows.meta?.last_page ?? 1);
        } catch (reason) {
            setError(Common.message(reason));
        } finally {
            setBusy(false);
        }
    }, [filters, perPage, organizationPerPage, adjustmentPerPage]);
    React.useEffect(() => { void load(); }, [load]);
    const updateFilter = (key: string, value: string) => setFilters((current) => ({ ...current, [key]: value }));
    const sortFinance = (column: string) => setFilters((current) => ({ ...current, sort_by: column, sort_dir: current.sort_by === column && current.sort_dir === 'asc' ? 'desc' : 'asc' }));
    const submitAdjustment = async (event: React.FormEvent): Promise<void> => {
        event.preventDefault();
        setBusy(true);
        setError('');
        const input: Record<string, unknown> = {
            ...adjustmentForm,
            adjustment_type: adjustmentForm.target_type === 'financial_adjustment' || adjustmentForm.target_type === 'payment' ? 'reversal' : 'adjustment',
            idempotency_key: crypto.randomUUID(),
        };
        if (['payment', 'financial_adjustment'].includes(adjustmentForm.target_type)) {
            delete input.credits_delta;
            delete input.revenue_delta_minor;
            delete input.cost_delta_minor;
        } else {
            input.credits_delta = Number(adjustmentForm.credits_delta || 0);
            input.revenue_delta_minor = Number(adjustmentForm.revenue_delta_minor || 0);
            input.cost_delta_minor = Number(adjustmentForm.cost_delta_minor || 0);
        }
        try {
            await workspaceApi.createFinancialAdjustment(input);
            notify('Financial adjustment recorded.');
            setAdjustmentForm({ target_type: 'call_ledger_entry', target_id: '', credits_delta: '', revenue_delta_minor: '', cost_delta_minor: '', reason: '' });
            await load(1, 1, 1);
        } catch (reason) {
            setError(Common.message(reason));
        } finally {
            setBusy(false);
        }
    };
    return <>
        <Common.Heading title="Finance" detail="Per-call ledger and organization margin reporting."
            action={<><Common.ExportDialogButton filters={Object.entries(filters).map(([key, value]) => [key.replaceAll('_', ' '), value])} onDownload={() => void workspaceApi.exportFinance(filters).catch((reason) => setError(Common.message(reason)))} scope="Finance records matching these filters" title="Export finance report"/>{user.role === 'super_admin' && <button className={Common.buttonClass} onClick={() => setAdjustmentOpen(true)} type="button"><Common.Icon name="plus" size={16}/>Record correction</button>}</>} />
        <div className="cf-finance-filters">
            <label className="cf-finance-filter"><span>Organization UUID</span><input aria-label="Organization UUID filter" className={Common.inputClass} onChange={(event) => updateFilter('organization_id', event.target.value)} placeholder="Enter organization UUID" value={filters.organization_id}/></label>
            <label className="cf-finance-filter"><span>Agent UUID</span><input aria-label="Agent UUID filter" className={Common.inputClass} onChange={(event) => updateFilter('agent_id', event.target.value)} placeholder="Enter agent UUID" value={filters.agent_id}/></label>
            <label className="cf-finance-filter"><span>Call status</span><Common.Select aria-label="Call status" className={Common.inputClass} onValueChange={(value) => updateFilter('status', value)} value={filters.status}><option value="">All statuses</option>{['ended', 'declined', 'unanswered', 'failed', 'cancelled'].map((status) => <option key={status}>{status}</option>)}</Common.Select></label>
            <Common.DateRangeFilter from={filters.from} label="Call date" onChange={(start, end) => { updateFilter('from', start); updateFilter('to', end); }} to={filters.to}/>
            <label className="cf-finance-filter"><span>Financial result</span><Common.Select aria-label="Profit or loss filter" className={Common.inputClass} onValueChange={(value) => updateFilter('result', value)} value={filters.result}><option value="">All results</option><option value="profit">Profit only</option><option value="loss">Loss only</option></Common.Select></label>
        </div>
        <div className="my-4 flex gap-2"><button className={view === 'calls' ? Common.buttonClass : Common.secondaryButton} onClick={() => setView('calls')} type="button">Call ledger</button><button className={view === 'organizations' ? Common.buttonClass : Common.secondaryButton} onClick={() => setView('organizations')} type="button">Organization totals</button></div>
        <Common.ErrorText error={error} />
        {user.role === 'super_admin' && <Common.AccessibleDialog onClose={() => setAdjustmentOpen(false)} open={adjustmentOpen} title="Record a financial correction" description="Corrections are immutable audit records and cannot be edited after submission."><form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={(event) => { event.preventDefault(); setConfirmAdjustment(true); }}>
            <label className="text-sm">Correction target<Common.Select className={`${Common.inputClass} mt-1`} onValueChange={(value) => setAdjustmentForm({ ...adjustmentForm, target_type: value })} value={adjustmentForm.target_type}><option value="call_ledger_entry">Call ledger entry</option><option value="wallet">Wallet</option><option value="payment">Paid payment reversal</option><option value="financial_adjustment">Reverse prior adjustment</option></Common.Select></label>
            <label className="text-sm">Target ID<input className={`${Common.inputClass} mt-1`} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, target_id: event.target.value })} required value={adjustmentForm.target_id}/></label>
            {!['payment', 'financial_adjustment'].includes(adjustmentForm.target_type) && <>
                <label className="text-sm">Credit change<input className={`${Common.inputClass} mt-1`} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, credits_delta: event.target.value })} type="number" value={adjustmentForm.credits_delta}/></label>
                {adjustmentForm.target_type === 'call_ledger_entry' && <><label className="text-sm">Revenue change (minor units)<input className={`${Common.inputClass} mt-1`} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, revenue_delta_minor: event.target.value })} type="number" value={adjustmentForm.revenue_delta_minor}/></label><label className="text-sm">Cost change (minor units)<input className={`${Common.inputClass} mt-1`} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, cost_delta_minor: event.target.value })} type="number" value={adjustmentForm.cost_delta_minor}/></label></>}
            </>}
            <label className="text-sm sm:col-span-2">Reason<input className={`${Common.inputClass} mt-1`} maxLength={500} minLength={5} onChange={(event) => setAdjustmentForm({ ...adjustmentForm, reason: event.target.value })} required value={adjustmentForm.reason}/></label>
            <div className="cf-dialog__actions col-span-full"><button className={Common.secondaryButton} onClick={() => setAdjustmentOpen(false)} type="button">Cancel</button><button className={Common.buttonClass} disabled={busy}>Review correction</button></div>
        </form></Common.AccessibleDialog>}
        <Common.ConfirmationDialog description={`Record this correction for target ${adjustmentForm.target_id || '(missing target)'}? This creates an immutable finance record.`} onCancel={() => setConfirmAdjustment(false)} onConfirm={() => { setConfirmAdjustment(false); void submitAdjustment({ preventDefault: () => undefined } as React.FormEvent); setAdjustmentOpen(false); }} open={confirmAdjustment} title="Confirm financial correction" confirmLabel="Record correction" busy={busy}/>
        {view === 'calls' ? <>
            <Common.DataTable busy={busy} empty={!calls.length} headings={['Call', 'Organization', 'Agent', <Common.SortButton column="occurred_at" label="Date" onSort={sortFinance} sortBy={filters.sort_by ?? 'occurred_at'} sortDirection={filters.sort_dir === 'asc' ? 'asc' : 'desc'}/>, <Common.SortButton column="revenue_minor" label="Revenue" onSort={sortFinance} sortBy={filters.sort_by ?? ''} sortDirection={filters.sort_dir === 'asc' ? 'asc' : 'desc'}/>, <Common.SortButton column="cost_minor" label="Cost" onSort={sortFinance} sortBy={filters.sort_by ?? ''} sortDirection={filters.sort_dir === 'asc' ? 'asc' : 'desc'}/>, <Common.SortButton column="profit_minor" label="Profit" onSort={sortFinance} sortBy={filters.sort_by ?? ''} sortDirection={filters.sort_dir === 'asc' ? 'asc' : 'desc'}/>] }>
                <>{calls.map((row) => <tr key={row.entry_id}><td className="p-3">{row.call_id.slice(0, 8)} · {row.status}</td><td className="p-3">{row.organization.name}</td><td className="p-3">{row.agent.name}</td><td className="p-3">{new Date(row.occurred_at).toLocaleDateString()}</td><td className="p-3">{Common.money(row.revenue_minor, row.currency)}</td><td className="p-3">{Common.money(row.cost_minor, row.currency)}</td><td className={`p-3 ${row.profit_minor < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{Common.money(row.profit_minor, row.currency)}</td></tr>)}</>
            </Common.DataTable>
            <Common.Pager page={page} lastPage={lastPage} perPage={perPage} setPage={(pageNo) => void load(pageNo, organizationPage)} setPerPage={(size) => { setPerPage(size); setPage(1); }}/>
        </> : <><Common.DataTable busy={busy} empty={!organizations.length} headings={[<Common.SortButton column="organization_name" label="Organization" onSort={sortFinance} sortBy={filters.sort_by ?? ''} sortDirection={filters.sort_dir === 'asc' ? 'asc' : 'desc'}/>, <Common.SortButton column="revenue_minor" label="Revenue" onSort={sortFinance} sortBy={filters.sort_by ?? ''} sortDirection={filters.sort_dir === 'asc' ? 'asc' : 'desc'}/>, <Common.SortButton column="cost_minor" label="Cost" onSort={sortFinance} sortBy={filters.sort_by ?? ''} sortDirection={filters.sort_dir === 'asc' ? 'asc' : 'desc'}/>, <Common.SortButton column="profit_minor" label="Profit" onSort={sortFinance} sortBy={filters.sort_by ?? ''} sortDirection={filters.sort_dir === 'asc' ? 'asc' : 'desc'}/>, 'Margin']}>
            <>{organizations.map((row) => <tr key={row.organization_id}><td className="p-3">{row.organization_name}</td><td className="p-3">{Common.money(row.revenue_minor)}</td><td className="p-3">{Common.money(row.cost_minor)}</td><td className="p-3">{Common.money(row.profit_minor)}</td><td className="p-3">{row.margin_percent === null ? '—' : `${row.margin_percent.toFixed(2)}%`}</td></tr>)}</>
        </Common.DataTable><Common.Pager page={organizationPage} lastPage={organizationLastPage} perPage={organizationPerPage} setPage={(pageNo) => void load(page, pageNo)} setPerPage={(size) => { setOrganizationPerPage(size); setOrganizationPage(1); }}/></>}
        <h3 className="mb-2 mt-6 font-semibold">Recent financial corrections</h3>
        <Common.DataTable busy={busy} empty={!adjustments.length} headings={['Organization', 'Target', 'Credits', 'Revenue Δ', 'Cost Δ', 'Reason', 'Date']}><>{adjustments.map((adjustment) => <tr key={adjustment.id}><td className="p-3">{adjustment.organization?.name ?? '—'}</td><td className="p-3">{adjustment.adjustment_type} · {adjustment.target_type}<span className="block text-xs text-slate-500">{adjustment.target_id.slice(0, 8)}</span></td><td className="p-3">{adjustment.credits_delta}</td><td className="p-3">{Common.money(adjustment.revenue_delta_minor, adjustment.currency)}</td><td className="p-3">{Common.money(adjustment.cost_delta_minor, adjustment.currency)}</td><td className="p-3">{adjustment.reason}</td><td className="p-3">{new Date(adjustment.created_at).toLocaleDateString()}</td></tr>)}</></Common.DataTable>
        <Common.Pager page={adjustmentPage} lastPage={adjustmentLastPage} perPage={adjustmentPerPage} setPage={(pageNo) => void load(page, organizationPage, pageNo)} setPerPage={(size) => { setAdjustmentPerPage(size); setAdjustmentPage(1); }}/>
    </>;
}
