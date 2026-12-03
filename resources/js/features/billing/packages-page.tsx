import * as React from 'react';
import * as Common from '../../workspace/components';
import type { Package, Payment } from '../../types';
import { billingApi } from './api';
import type { SectionProps } from '../../workspace/types';
import { useRequestSequence } from '../../shared/useRequestSequence';

export function PackagesPage({ notify }: SectionProps) {
    const [packages, setPackages] = React.useState<Package[]>([]);
    const [packagePage, setPackagePage] = React.useState(1);
    const [packageLastPage, setPackageLastPage] = React.useState(1);
    const [packagePerPage, setPackagePerPage] = React.useState(10);
    const [packageSort, setPackageSort] = React.useState('sort_order');
    const [packageSortDirection, setPackageSortDirection] = React.useState<'asc' | 'desc'>('asc');
    const [payments, setPayments] = React.useState<Payment[]>([]);
    const [paymentPage, setPaymentPage] = React.useState(1);
    const [paymentLastPage, setPaymentLastPage] = React.useState(1);
    const [paymentPerPage, setPaymentPerPage] = React.useState(10);
    const [paymentStatus, setPaymentStatus] = React.useState('');
    const [paymentOrganization, setPaymentOrganization] = React.useState('');
    const [paymentProvider, setPaymentProvider] = React.useState('');
    const [from, setFrom] = React.useState('');
    const [to, setTo] = React.useState('');
    const [paymentSort, setPaymentSort] = React.useState('created_at');
    const [paymentSortDirection, setPaymentSortDirection] = React.useState<'asc' | 'desc'>('desc');
    const [view, setView] = React.useState<'packages' | 'purchases'>('packages');
    const [form, setForm] = React.useState<Record<string, string>>({ code: '', name: '', description: '', price_minor: '0', currency: 'INR', credits: '100', validity_days: '365', status: 'active', sort_order: '0' });
    const [editing, setEditing] = React.useState<string>();
    const [formOpen, setFormOpen] = React.useState(false);
    const [error, setError] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const [packageTotal, setPackageTotal] = React.useState(0);
    const [paymentTotal, setPaymentTotal] = React.useState(0);
    const packageRequests = useRequestSequence();
    const paymentRequests = useRequestSequence();

    const loadPackages = React.useCallback(async (pageNumber = 1, pageSize = packagePerPage) => {
        const requestId = packageRequests.begin();
        setBusy(true);
        try {
            const response = await billingApi.packages(true, { page: pageNumber, per_page: pageSize, sort_by: packageSort, sort_dir: packageSortDirection });
            if (!packageRequests.isCurrent(requestId)) return;
            setPackages(response.data);
            setPackagePage(response.meta?.current_page ?? pageNumber);
            setPackageLastPage(response.meta?.last_page ?? 1);
            setPackageTotal(response.meta?.total ?? 0);
        } catch (reason) { if (packageRequests.isCurrent(requestId)) setError(Common.message(reason)); }
        finally { if (packageRequests.isCurrent(requestId)) setBusy(false); }
    }, [packagePerPage, packageSort, packageSortDirection, packageRequests]);
    const loadPayments = React.useCallback(async (pageNumber = 1, pageSize = paymentPerPage) => {
        const requestId = paymentRequests.begin();
        setBusy(true);
        try {
            const filters = { status: paymentStatus, organization: paymentOrganization, provider: paymentProvider, from, to, page: pageNumber, per_page: pageSize, sort_by: paymentSort, sort_dir: paymentSortDirection };
            const response = await billingApi.payments(true, pageNumber, undefined, filters);
            if (!paymentRequests.isCurrent(requestId)) return;
            setPayments(response.data);
            setPaymentPage(response.meta?.current_page ?? pageNumber);
            setPaymentLastPage(response.meta?.last_page ?? 1);
            setPaymentTotal(response.meta?.total ?? 0);
        } catch (reason) { if (paymentRequests.isCurrent(requestId)) setError(Common.message(reason)); }
        finally { if (paymentRequests.isCurrent(requestId)) setBusy(false); }
    }, [paymentPerPage, paymentStatus, paymentOrganization, paymentProvider, from, to, paymentSort, paymentSortDirection, paymentRequests]);
    React.useEffect(() => { void loadPackages(1); }, [loadPackages]);
    React.useEffect(() => { void loadPayments(1); }, [loadPayments]);
    const defaultForm = () => ({ code: '', name: '', description: '', price_minor: '0', currency: 'INR', credits: '100', validity_days: '365', status: 'active', sort_order: '0' });
    const openForm = (item?: Package) => {
        setEditing(item?.id);
        setForm(item ? { code: item.code, name: item.name, description: item.description ?? '', price_minor: String(item.price_minor), currency: item.currency, credits: String(item.credits), validity_days: String(item.validity_days ?? ''), status: item.status, sort_order: String(item.sort_order) } : defaultForm());
        setFormOpen(true);
    };
    const save = async () => {
        setBusy(true);
        try {
            await billingApi.savePackage({ ...form, price_minor: Number(form.price_minor), credits: Number(form.credits), validity_days: form.validity_days ? Number(form.validity_days) : null, sort_order: Number(form.sort_order) }, editing);
            notify(editing ? 'Package updated.' : 'Package created.');
            setFormOpen(false);
            setForm(defaultForm());
            setEditing(undefined);
            await loadPackages();
        } catch (reason) { notify(Common.message(reason), true); }
        finally { setBusy(false); }
    };
    const sortPackage = (column: string) => { setPackageSortDirection(packageSort === column && packageSortDirection === 'asc' ? 'desc' : 'asc'); setPackageSort(column); };
    const sortPayment = (column: string) => { setPaymentSortDirection(paymentSort === column && paymentSortDirection === 'asc' ? 'desc' : 'asc'); setPaymentSort(column); };
    const purchaseFilters: Array<[string, string]> = [['Organization', paymentOrganization], ['Provider', paymentProvider], ['Status', paymentStatus], ['Date', from || to ? `${from || 'Any'} – ${to || 'Any'}` : '']];

    return <>
        <Common.Heading action={view === 'packages' ? <button className={Common.buttonClass} onClick={() => openForm()} type="button"><Common.Icon name="plus" size={16}/>New package</button> : <Common.ExportDialogButton filters={purchaseFilters} onDownload={() => billingApi.exportPayments({ organization: paymentOrganization, provider: paymentProvider, status: paymentStatus, from, to })} recordCount={paymentTotal} scope="Payment history" title="Export purchase history"/>} detail="Manage credit offers and review customer purchases." icon="packages" title="Packages & purchases"/>
        <div aria-label="Package and purchase views" className="cf-status-tabs" role="tablist"><button aria-selected={view === 'packages'} onClick={() => setView('packages')} role="tab" type="button">Packages <span>({packageTotal})</span></button><button aria-selected={view === 'purchases'} onClick={() => setView('purchases')} role="tab" type="button">Purchase history <span>({paymentTotal})</span></button></div>
        <Common.ErrorText error={error}/>
        {view === 'packages' ? <><Common.DataTable busy={busy} empty={!packages.length} headings={[<Common.SortButton column="name" label="Package" onSort={sortPackage} sortBy={packageSort} sortDirection={packageSortDirection}/>, <Common.SortButton column="price_minor" label="Price" onSort={sortPackage} sortBy={packageSort} sortDirection={packageSortDirection}/>, <Common.SortButton column="credits" label="Credits" onSort={sortPackage} sortBy={packageSort} sortDirection={packageSortDirection}/>, <Common.SortButton column="status" label="Status" onSort={sortPackage} sortBy={packageSort} sortDirection={packageSortDirection}/>, 'Actions']}><>{packages.map((item) => <tr key={item.id}><td>{item.name}<span className="block text-xs text-slate-500">{item.code}</span></td><td>{Common.money(item.price_minor, item.currency)}</td><td>{new Intl.NumberFormat().format(item.credits)}</td><td><Common.StatusBadge value={item.status}/></td><td><button aria-label={`Edit ${item.name}`} className="cf-icon-action" onClick={() => openForm(item)} title="Edit package" type="button"><Common.Icon name="edit" size={16}/></button><Common.ConfirmActionButton ariaLabel={`Delete ${item.name}`} danger description={`Delete package ${item.name}? Purchase history will remain available.`} icon="delete" onConfirm={() => void billingApi.deletePackage(item.id).then(() => { notify('Package deleted.'); return loadPackages(); }).catch((reason) => notify(Common.message(reason), true))} title="Delete package"/></td></tr>)}</></Common.DataTable><Common.Pager page={packagePage} lastPage={packageLastPage} perPage={packagePerPage} setPage={(nextPage) => void loadPackages(nextPage)} setPerPage={(size) => { setPackagePerPage(size); setPackagePage(1); }}/></> : <><div className="cf-filter-row"><label className="cf-filter-field"><span>Organization</span><input aria-label="Search organization payments" className={Common.inputClass} onChange={(event) => setPaymentOrganization(event.target.value)} placeholder="Name, email, or code" value={paymentOrganization}/></label><label className="cf-filter-field"><span>Provider</span><Common.Select aria-label="Payment provider filter" className={Common.inputClass} onValueChange={(value) => setPaymentProvider(value)} value={paymentProvider}><option value="">All providers</option><option value="stripe">Stripe</option></Common.Select></label><label className="cf-filter-field"><span>Status</span><Common.Select aria-label="Payment status filter" className={Common.inputClass} onValueChange={(value) => setPaymentStatus(value)} value={paymentStatus}><option value="">All statuses</option>{['pending', 'paid', 'failed', 'refunded'].map((value) => <option key={value}>{value}</option>)}</Common.Select></label><Common.DateRangeFilter from={from} label="Payment date" onChange={(start, end) => { setFrom(start); setTo(end); }} to={to}/></div><Common.DataTable busy={busy} empty={!payments.length} headings={['Payment ID', 'Organization', <Common.SortButton column="package_name" label="Package" onSort={sortPayment} sortBy={paymentSort} sortDirection={paymentSortDirection}/>, <Common.SortButton column="amount_minor" label="Amount" onSort={sortPayment} sortBy={paymentSort} sortDirection={paymentSortDirection}/>, <Common.SortButton column="credits" label="Credits" onSort={sortPayment} sortBy={paymentSort} sortDirection={paymentSortDirection}/>, 'Provider', <Common.SortButton column="status" label="Status" onSort={sortPayment} sortBy={paymentSort} sortDirection={paymentSortDirection}/>, 'Paid at', <Common.SortButton column="created_at" label="Created at" onSort={sortPayment} sortBy={paymentSort} sortDirection={paymentSortDirection}/>]}><>{payments.map((payment) => <tr key={payment.id}><td title={payment.id}>{payment.id.slice(0, 8)}</td><td>{payment.organization?.name ?? '—'}</td><td>{payment.package_name}</td><td>{Common.money(payment.amount_minor, payment.currency)}</td><td>{new Intl.NumberFormat().format(payment.credits)}</td><td>{payment.provider}</td><td><Common.StatusBadge value={payment.status}/></td><td>{payment.paid_at ? new Date(payment.paid_at).toLocaleString() : '—'}</td><td>{new Date(payment.created_at).toLocaleString()}</td></tr>)}</></Common.DataTable><Common.Pager page={paymentPage} lastPage={paymentLastPage} perPage={paymentPerPage} setPage={(nextPage) => void loadPayments(nextPage)} setPerPage={(size) => { setPaymentPerPage(size); setPaymentPage(1); }}/></>}
        <Common.AccessibleDialog description="Set the price, credits, validity, and visibility of this credit package." onClose={() => setFormOpen(false)} open={formOpen} title={editing ? 'Edit package' : 'New package'}>
            <Common.ConfirmingForm busy={busy} description={`${editing ? 'Save changes to' : 'Create'} package ${form.name || 'this package'}?`} onConfirm={() => void save()} title={editing ? 'Confirm package changes' : 'Confirm new package'}>
                <div className="grid gap-3 sm:grid-cols-2">{[['code', 'Code'], ['name', 'Name'], ['price_minor', 'Price (minor units)'], ['currency', 'Currency'], ['credits', 'Credits'], ['validity_days', 'Validity (days)'], ['sort_order', 'Sort order']].map(([key, label]) => <label className="text-sm" key={key}>{label}<input autoComplete="off" className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, [key]: event.target.value })} required={key !== 'validity_days'} type={['price_minor', 'credits', 'validity_days', 'sort_order'].includes(key) ? 'number' : 'text'} value={form[key]}/></label>)}<label className="text-sm">Status<Common.Select className={`${Common.inputClass} mt-1`} onValueChange={(value) => setForm({ ...form, status: value })} value={form.status}><option>active</option><option>inactive</option></Common.Select></label><label className="text-sm sm:col-span-2">Description<textarea className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, description: event.target.value })} rows={3} value={form.description}/></label></div><div className="cf-dialog__actions"><button className={Common.secondaryButton} onClick={() => setFormOpen(false)} type="button">Cancel</button><button className={Common.buttonClass} disabled={busy} type="submit">Review package</button></div>
            </Common.ConfirmingForm>
        </Common.AccessibleDialog>
    </>;
}

