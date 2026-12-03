import * as React from 'react';
import * as Common from '../../workspace/components';
import type { Payment } from '../../types';
import { billingApi } from './api';
import type { SectionProps } from '../../workspace/types';
import { useRequestSequence } from '../../shared/useRequestSequence';

export function PaymentsPage({ user, organizationId, notify }: SectionProps) {
    const admin = user.account_type === 'staff';
    const [payments, setPayments] = React.useState<Payment[]>([]);
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState('');
    const [page, setPage] = React.useState(1);
    const [lastPage, setLastPage] = React.useState(1);
    const [perPage, setPerPage] = React.useState(10);
    const [status, setStatus] = React.useState('');
    const [organization, setOrganization] = React.useState('');
    const [from, setFrom] = React.useState('');
    const [to, setTo] = React.useState('');
    const [sortBy, setSortBy] = React.useState('created_at');
    const [sortDirection, setSortDirection] = React.useState<'asc' | 'desc'>('desc');
    const [refreshingPaymentId, setRefreshingPaymentId] = React.useState<string | null>(null);
    const requests = useRequestSequence();
    const load = React.useCallback(async (pageNumber = 1) => {
        const requestId = requests.begin();
        setBusy(true);
        setError('');
        try {
            const filters = { status, organization: admin ? organization : '', from, to, per_page: perPage, sort_by: sortBy, sort_dir: sortDirection };
            const result = await billingApi.payments(admin, pageNumber, organizationId, filters);
            if (!requests.isCurrent(requestId)) return;
            setPayments(result.data);
            setPage(result.meta?.current_page ?? pageNumber);
            setLastPage(result.meta?.last_page ?? 1);
        } catch (reason) {
            if (requests.isCurrent(requestId)) setError(Common.message(reason));
        } finally {
            if (requests.isCurrent(requestId)) setBusy(false);
        }
    }, [admin, organizationId, status, organization, from, to, perPage, sortBy, sortDirection, requests]);
    React.useEffect(() => { void load(); }, [load]);
    const sort = (column: string) => { setSortDirection(sortBy === column && sortDirection === 'asc' ? 'desc' : 'asc'); setSortBy(column); };
    const refreshPayment = async (payment: Payment): Promise<void> => {
        setRefreshingPaymentId(payment.id);
        try {
            const response = await billingApi.refreshPendingPayment(payment.id);
            setPayments((current) => current.map((item) => item.id === payment.id ? response.data : item));
            notify(response.data.status === 'paid'
                ? 'Payment confirmed. Wallet credits have been added.'
                : response.data.status === 'failed'
                    ? 'This checkout session expired. Start a new purchase if needed.'
                    : 'Payment is still pending. Check again in a moment.');
        } catch (reason) {
            notify(Common.message(reason), true);
        } finally {
            setRefreshingPaymentId(null);
        }
    };
    const exportFilters: Array<[string, string]> = [['Status', status], ['Organization', organization], ['From', from], ['To', to]];
    return <>
        <Common.Heading title="Payment history" icon="payments" detail={admin ? 'Review purchases across organizations.' : 'Your purchases and checkout status.'}
            action={admin && <Common.ExportDialogButton filters={exportFilters} onDownload={() => billingApi.exportPayments({ status, organization, from, to, sort_by: sortBy, sort_dir: sortDirection })} scope="Payment history matching these filters" title="Export payment history" />} />
        <div className="cf-filter-row">
            {admin && <input aria-label="Search organization" className={Common.inputClass} onChange={(event) => setOrganization(event.target.value)} placeholder="Organization name, email or code" value={organization} />}
            <Common.Select aria-label="Payment status filter" className={Common.inputClass} onValueChange={(value) => setStatus(value)} value={status}><option value="">All statuses</option>{['pending', 'paid', 'failed', 'refunded'].map((value) => <option key={value}>{value}</option>)}</Common.Select>
            <Common.DateRangeFilter from={from} label="Payment date" onChange={(start, end) => { setFrom(start); setTo(end); }} to={to} />
        </div>
        <Common.ErrorText error={error} />
        <Common.DataTable busy={busy} empty={!payments.length} headings={[<Common.SortButton column="package_name" label="Package" onSort={sort} sortBy={sortBy} sortDirection={sortDirection} />, ...(admin ? ['Organization'] : []), <Common.SortButton column="amount_minor" label="Amount" onSort={sort} sortBy={sortBy} sortDirection={sortDirection} />, 'Credits', 'Provider', <Common.SortButton column="status" label="Status" onSort={sort} sortBy={sortBy} sortDirection={sortDirection} />, <Common.SortButton column="created_at" label="Date" onSort={sort} sortBy={sortBy} sortDirection={sortDirection} />, ...(!admin ? ['Actions'] : [])]}>
            <>{payments.map((payment) => <tr key={payment.id}><td>{payment.package_name}</td>{admin && <td>{payment.organization?.name ?? '—'}</td>}<td>{Common.money(payment.amount_minor, payment.currency)}</td><td>{payment.credits}</td><td>{payment.provider}</td><td><Common.StatusBadge value={payment.status} /></td><td>{payment.paid_at ? new Date(payment.paid_at).toLocaleString() : new Date(payment.created_at).toLocaleString()}</td>{!admin && <td>{payment.status === 'pending' ? <button className={Common.secondaryButton} disabled={refreshingPaymentId !== null} onClick={() => void refreshPayment(payment)} type="button">{refreshingPaymentId === payment.id ? 'Fetching…' : 'Fetch status'}</button> : '—'}</td>}</tr>)}</>
        </Common.DataTable>
        <Common.Pager page={page} lastPage={lastPage} perPage={perPage} setPage={(next) => void load(next)} setPerPage={(size) => { setPerPage(size); setPage(1); }} />
    </>;
}

