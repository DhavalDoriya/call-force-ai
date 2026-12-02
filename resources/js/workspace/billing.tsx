import * as React from 'react';
import * as Common from './components';
import type { Package, Payment } from '../types';
import { workspaceApi, type GatewaySettings, type Wallet, type WalletTransaction } from '../lib/workspace';
import type { SectionProps } from './types';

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

    const loadPackages = React.useCallback(async (pageNumber = 1, pageSize = packagePerPage) => {
        setBusy(true);
        try {
            const response = await workspaceApi.packages(true, { page: pageNumber, per_page: pageSize, sort_by: packageSort, sort_dir: packageSortDirection });
            setPackages(response.data);
            setPackagePage(response.meta?.current_page ?? pageNumber);
            setPackageLastPage(response.meta?.last_page ?? 1);
            setPackageTotal(response.meta?.total ?? 0);
        } catch (reason) { setError(Common.message(reason)); }
        finally { setBusy(false); }
    }, [packagePerPage, packageSort, packageSortDirection]);
    const loadPayments = React.useCallback(async (pageNumber = 1, pageSize = paymentPerPage) => {
        setBusy(true);
        try {
            const filters = { status: paymentStatus, from, to, page: pageNumber, per_page: pageSize, sort_by: paymentSort, sort_dir: paymentSortDirection };
            const response = await workspaceApi.payments(true, pageNumber, undefined, filters);
            setPayments(response.data);
            setPaymentPage(response.meta?.current_page ?? pageNumber);
            setPaymentLastPage(response.meta?.last_page ?? 1);
            setPaymentTotal(response.meta?.total ?? 0);
        } catch (reason) { setError(Common.message(reason)); }
        finally { setBusy(false); }
    }, [paymentPerPage, paymentStatus, from, to, paymentSort, paymentSortDirection]);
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
            await workspaceApi.savePackage({ ...form, price_minor: Number(form.price_minor), credits: Number(form.credits), validity_days: form.validity_days ? Number(form.validity_days) : null, sort_order: Number(form.sort_order) }, editing);
            notify(editing ? 'Package updated.' : 'Package created.');
            setFormOpen(false);
            setForm(defaultForm());
            setEditing(undefined);
            await loadPackages();
        } catch (reason) { setError(Common.message(reason)); }
        finally { setBusy(false); }
    };
    const sortPackage = (column: string) => { setPackageSortDirection(packageSort === column && packageSortDirection === 'asc' ? 'desc' : 'asc'); setPackageSort(column); };
    const sortPayment = (column: string) => { setPaymentSortDirection(paymentSort === column && paymentSortDirection === 'asc' ? 'desc' : 'asc'); setPaymentSort(column); };
    const purchaseFilters: Array<[string, string]> = [['Status', paymentStatus], ['Date', from || to ? `${from || 'Any'} – ${to || 'Any'}` : '']];

    return <>
        <Common.Heading action={view === 'packages' ? <button className={Common.buttonClass} onClick={() => openForm()} type="button"><Common.Icon name="plus" size={16}/>New package</button> : <Common.ExportDialogButton filters={purchaseFilters} onDownload={() => void workspaceApi.exportPayments({ status: paymentStatus, from, to }).catch((reason) => setError(Common.message(reason)))} recordCount={paymentTotal} scope="Payment history" title="Export purchase history"/>} detail="Manage credit offers and review customer purchases." title="Packages & purchases"/>
        <div aria-label="Package and purchase views" className="cf-status-tabs" role="tablist"><button aria-selected={view === 'packages'} onClick={() => setView('packages')} role="tab" type="button">Packages <span>({packageTotal})</span></button><button aria-selected={view === 'purchases'} onClick={() => setView('purchases')} role="tab" type="button">Purchase history <span>({paymentTotal})</span></button></div>
        <Common.ErrorText error={error}/>
        {view === 'packages' ? <><Common.DataTable busy={busy} empty={!packages.length} headings={[<Common.SortButton column="name" label="Package" onSort={sortPackage} sortBy={packageSort} sortDirection={packageSortDirection}/>, <Common.SortButton column="price_minor" label="Price" onSort={sortPackage} sortBy={packageSort} sortDirection={packageSortDirection}/>, <Common.SortButton column="credits" label="Credits" onSort={sortPackage} sortBy={packageSort} sortDirection={packageSortDirection}/>, <Common.SortButton column="status" label="Status" onSort={sortPackage} sortBy={packageSort} sortDirection={packageSortDirection}/>, 'Actions']}><>{packages.map((item) => <tr key={item.id}><td>{item.name}<span className="block text-xs text-slate-500">{item.code}</span></td><td>{Common.money(item.price_minor, item.currency)}</td><td>{new Intl.NumberFormat().format(item.credits)}</td><td><Common.StatusBadge value={item.status}/></td><td><button aria-label={`Edit ${item.name}`} className="cf-icon-action" onClick={() => openForm(item)} title="Edit package" type="button"><Common.Icon name="edit" size={16}/></button><Common.ConfirmActionButton ariaLabel={`Delete ${item.name}`} danger description={`Delete package ${item.name}? Purchase history will remain available.`} icon="delete" onConfirm={() => void workspaceApi.deletePackage(item.id).then(() => loadPackages()).catch((reason) => setError(Common.message(reason)))} title="Delete package"/></td></tr>)}</></Common.DataTable><Common.Pager page={packagePage} lastPage={packageLastPage} perPage={packagePerPage} setPage={(nextPage) => void loadPackages(nextPage)} setPerPage={(size) => { setPackagePerPage(size); setPackagePage(1); }}/></> : <><div className="cf-filter-row"><select aria-label="Payment status filter" className={Common.inputClass} onChange={(event) => setPaymentStatus(event.target.value)} value={paymentStatus}><option value="">All statuses</option>{['pending', 'paid', 'failed', 'refunded'].map((value) => <option key={value}>{value}</option>)}</select><Common.DateRangeFilter from={from} label="Payment date" onChange={(start, end) => { setFrom(start); setTo(end); }} to={to}/></div><Common.DataTable busy={busy} empty={!payments.length} headings={[<Common.SortButton column="package_name" label="Package" onSort={sortPayment} sortBy={paymentSort} sortDirection={paymentSortDirection}/>, <Common.SortButton column="amount_minor" label="Amount" onSort={sortPayment} sortBy={paymentSort} sortDirection={paymentSortDirection}/>, <Common.SortButton column="credits" label="Credits" onSort={sortPayment} sortBy={paymentSort} sortDirection={paymentSortDirection}/>, <Common.SortButton column="status" label="Status" onSort={sortPayment} sortBy={paymentSort} sortDirection={paymentSortDirection}/>, <Common.SortButton column="created_at" label="Date" onSort={sortPayment} sortBy={paymentSort} sortDirection={paymentSortDirection}/>]}><>{payments.map((payment) => <tr key={payment.id}><td>{payment.package_name}</td><td>{Common.money(payment.amount_minor, payment.currency)}</td><td>{payment.credits}</td><td><Common.StatusBadge value={payment.status}/></td><td>{new Date(payment.created_at).toLocaleDateString()}</td></tr>)}</></Common.DataTable><Common.Pager page={paymentPage} lastPage={paymentLastPage} perPage={paymentPerPage} setPage={(nextPage) => void loadPayments(nextPage)} setPerPage={(size) => { setPaymentPerPage(size); setPaymentPage(1); }}/></>}
        <Common.AccessibleDialog description="Set the price, credits, validity, and visibility of this credit package." onClose={() => setFormOpen(false)} open={formOpen} title={editing ? 'Edit package' : 'New package'}>
            <Common.ConfirmingForm busy={busy} description={`${editing ? 'Save changes to' : 'Create'} package ${form.name || 'this package'}?`} onConfirm={() => void save()} title={editing ? 'Confirm package changes' : 'Confirm new package'}>
                <div className="grid gap-3 sm:grid-cols-2">{[['code', 'Code'], ['name', 'Name'], ['price_minor', 'Price (minor units)'], ['currency', 'Currency'], ['credits', 'Credits'], ['validity_days', 'Validity (days)'], ['sort_order', 'Sort order']].map(([key, label]) => <label className="text-sm" key={key}>{label}<input autoComplete="off" className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, [key]: event.target.value })} required={key !== 'validity_days'} type={['price_minor', 'credits', 'validity_days', 'sort_order'].includes(key) ? 'number' : 'text'} value={form[key]}/></label>)}<label className="text-sm">Status<select className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, status: event.target.value })} value={form.status}><option>active</option><option>inactive</option></select></label><label className="text-sm sm:col-span-2">Description<textarea className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, description: event.target.value })} rows={3} value={form.description}/></label></div><div className="cf-dialog__actions"><button className={Common.secondaryButton} onClick={() => setFormOpen(false)} type="button">Cancel</button><button className={Common.buttonClass} disabled={busy} type="submit">Review package</button></div>
            </Common.ConfirmingForm>
        </Common.AccessibleDialog>
    </>;
}

export function PaymentsPage({ user, organizationId }: SectionProps) {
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
    const load = React.useCallback(async (pageNumber = 1) => {
        setBusy(true);
        setError('');
        try {
            const filters = { status, organization: admin ? organization : '', from, to, per_page: perPage, sort_by: sortBy, sort_dir: sortDirection };
            const result = await workspaceApi.payments(admin, pageNumber, organizationId, filters);
            setPayments(result.data);
            setPage(result.meta?.current_page ?? pageNumber);
            setLastPage(result.meta?.last_page ?? 1);
        } catch (reason) {
            setError(Common.message(reason));
        } finally {
            setBusy(false);
        }
    }, [admin, organizationId, status, organization, from, to, perPage, sortBy, sortDirection]);
    React.useEffect(() => { void load(); }, [load]);
    const sort = (column: string) => { setSortDirection(sortBy === column && sortDirection === 'asc' ? 'desc' : 'asc'); setSortBy(column); };
    const exportFilters: Array<[string, string]> = [['Status', status], ['Organization', organization], ['From', from], ['To', to]];
    return <>
        <Common.Heading title="Payment history" detail={admin ? 'Review purchases across organizations.' : 'Your purchases and checkout status.'}
            action={admin && <Common.ExportDialogButton filters={exportFilters} onDownload={() => void workspaceApi.exportPayments({ status, organization, from, to, sort_by: sortBy, sort_dir: sortDirection }).catch((reason) => setError(Common.message(reason)))} scope="Payment history matching these filters" title="Export payment history"/>}/>
        <div className="cf-filter-row">
            {admin && <input aria-label="Search organization" className={Common.inputClass} onChange={(event) => setOrganization(event.target.value)} placeholder="Organization name, email or code" value={organization}/>}
            <select aria-label="Payment status filter" className={Common.inputClass} onChange={(event) => setStatus(event.target.value)} value={status}><option value="">All statuses</option>{['pending', 'paid', 'failed', 'refunded'].map((value) => <option key={value}>{value}</option>)}</select>
            <Common.DateRangeFilter from={from} label="Payment date" onChange={(start, end) => { setFrom(start); setTo(end); }} to={to}/>
        </div>
        <Common.ErrorText error={error}/>
        <Common.DataTable busy={busy} empty={!payments.length} headings={[<Common.SortButton column="package_name" label="Package" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>, ...(admin ? ['Organization'] : []), <Common.SortButton column="amount_minor" label="Amount" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>, 'Credits', 'Provider', <Common.SortButton column="status" label="Status" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>, <Common.SortButton column="created_at" label="Date" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>]}>
            <>{payments.map((payment) => <tr key={payment.id}><td>{payment.package_name}</td>{admin && <td>{(payment as Payment & { organization?: { name: string } }).organization?.name ?? '—'}</td>}<td>{Common.money(payment.amount_minor, payment.currency)}</td><td>{payment.credits}</td><td>{payment.provider}</td><td><Common.StatusBadge value={payment.status}/></td><td>{payment.paid_at ? new Date(payment.paid_at).toLocaleString() : new Date(payment.created_at).toLocaleString()}</td></tr>)}</>
        </Common.DataTable>
        <Common.Pager page={page} lastPage={lastPage} perPage={perPage} setPage={(next) => void load(next)} setPerPage={(size) => { setPerPage(size); setPage(1); }}/>
    </>;
}

export function GatewayPage({ notify }: SectionProps) {
    const [gateway, setGateway] = React.useState<GatewaySettings | null>(null);
    const [form, setForm] = React.useState<Record<string, string | boolean>>({ provider: 'stripe', environment: 'test', publishable_key: '', secret_key: '', webhook_secret: '', is_active: false });
    const [error, setError] = React.useState('');
    const [testResult, setTestResult] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const [testing, setTesting] = React.useState(false);
    const [confirmSave, setConfirmSave] = React.useState(false);

    React.useEffect(() => {
        void workspaceApi.gateway().then((response) => {
            setGateway(response.data);
            if (response.data) {
                setForm({ provider: response.data.provider, environment: response.data.environment, publishable_key: response.data.publishable_key ?? '', secret_key: '', webhook_secret: '', is_active: response.data.is_active });
            }
        }).catch((reason) => setError(Common.message(reason)));
    }, []);

    const save = async () => {
        setBusy(true);
        setError('');
        setTestResult('');
        try {
            const payload = Object.fromEntries(Object.entries(form).filter(([key, value]) => !['secret_key', 'webhook_secret'].includes(key) || value !== ''));
            const result = await workspaceApi.saveGateway(payload);
            setGateway(result.data);
            setForm({ ...form, secret_key: '', webhook_secret: '' });
            notify('Payment gateway settings saved.');
        } catch (reason) {
            setError(Common.message(reason));
        } finally {
            setBusy(false);
        }
    };

    const testConnection = async () => {
        setTesting(true);
        setError('');
        setTestResult('');
        try {
            const response = await workspaceApi.testGateway({ provider: String(form.provider), secret_key: String(form.secret_key ?? '') });
            setTestResult(response.data.account_name ? `Connected to ${response.data.account_name}.` : response.data.message);
        } catch (reason) {
            setError(Common.message(reason));
        } finally {
            setTesting(false);
        }
    };

    return <>
        <Common.Heading title="Payment gateway" detail="Update payment credentials and verify your Stripe connection."/>
        {gateway && <div className="cf-gateway-status"><Common.StatusBadge value={gateway.is_active ? 'active' : 'inactive'}/><span>{gateway.environment} environment</span><span>Publishable key: {gateway.key_last_four ? `•••• ${gateway.key_last_four}` : 'not set'}</span><span>Secret key: {gateway.has_secret_key ? 'saved' : 'not set'}</span><span>Webhook secret: {gateway.has_webhook_secret ? 'saved' : 'not set'}</span></div>}
        <Common.ErrorText error={error}/>
        {testResult && <p className="cf-gateway-result" role="status"><Common.Icon name="check" size={17}/>{testResult}</p>}
        <form className="cf-gateway-form" onSubmit={(event) => { event.preventDefault(); setConfirmSave(true); }}>
            <label className="text-sm">Provider<select className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, provider: event.target.value })} value={String(form.provider)}><option value="stripe">Stripe</option></select></label>
            <label className="text-sm">Environment<select className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, environment: event.target.value })} value={String(form.environment)}><option value="test">Test</option><option value="live">Live</option></select></label>
            <label className="text-sm">Publishable key<input autoComplete="off" className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, publishable_key: event.target.value })} placeholder="pk_test_…" type="text" value={String(form.publishable_key ?? '')}/></label>
            <label className="text-sm">Secret key<input autoComplete="new-password" className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, secret_key: event.target.value })} placeholder={gateway?.has_secret_key ? 'Saved securely — enter to replace' : 'sk_test_…'} type="password" value={String(form.secret_key ?? '')}/></label>
            <label className="text-sm">Webhook secret<input autoComplete="new-password" className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, webhook_secret: event.target.value })} placeholder={gateway?.has_webhook_secret ? 'Saved securely — enter to replace' : 'whsec_…'} type="password" value={String(form.webhook_secret ?? '')}/></label>
            <label className="cf-gateway-enable"><input checked={Boolean(form.is_active)} onChange={(event) => setForm({ ...form, is_active: event.target.checked })} type="checkbox"/>Use this gateway for new checkouts</label>
            <div className="cf-gateway-actions"><button className={Common.buttonClass} disabled={busy} type="submit"><Common.Icon name="check" size={16}/>{busy ? 'Saving…' : 'Update settings'}</button><button className={Common.secondaryButton} disabled={testing} onClick={() => void testConnection()} type="button"><Common.Icon name="gateway" size={16}/>{testing ? 'Testing…' : 'Test connection'}</button></div>
        </form>
        <Common.ConfirmationDialog description="Update the saved payment gateway settings? New checkout sessions will use the selected configuration when enabled." onCancel={() => setConfirmSave(false)} onConfirm={() => { setConfirmSave(false); void save(); }} open={confirmSave} title="Confirm gateway update" confirmLabel="Update settings" busy={busy}/>
    </>;
}

export function WalletPage({ notify, organizationId }: SectionProps) {
    const [wallet,setWallet]=React.useState<Wallet|null>(null); const [transactions,setTransactions]=React.useState<WalletTransaction[]>([]); const [packages,setPackages]=React.useState<Package[]>([]); const [payments,setPayments]=React.useState<Payment[]>([]); const [error,setError]=React.useState(''); const [busy,setBusy]=React.useState(false); const [transactionPage,setTransactionPage]=React.useState(1); const [transactionLastPage,setTransactionLastPage]=React.useState(1);
    const [transactionPerPage,setTransactionPerPage]=React.useState(10); const [pendingPackage,setPendingPackage]=React.useState<Package|null>(null);
    const load=React.useCallback(async(page=transactionPage)=>{setBusy(true);try{const [w,t,p,h]=await Promise.all([workspaceApi.wallet(organizationId),workspaceApi.walletTransactions(page,organizationId,{per_page:transactionPerPage}),workspaceApi.packages(),workspaceApi.payments(false,1,organizationId)]);setWallet(w.data);setTransactions(t.data);setTransactionPage(t.meta?.current_page??page);setTransactionLastPage(t.meta?.last_page??1);setPackages(p.data);setPayments(h.data);}catch(e){setError(Common.message(e));}finally{setBusy(false);}},[transactionPage,transactionPerPage,organizationId]);React.useEffect(()=>{void load();},[load]);
    const checkout=async(item:Package)=>{setBusy(true);try{const idempotencyKey=crypto.randomUUID();const result=await workspaceApi.checkout(item.id,idempotencyKey,organizationId);notify('Checkout session created. Redirecting to Stripe test checkout.');window.location.assign(result.data.checkout_url);}catch(e){setError(Common.message(e));setBusy(false);}};
    return <><Common.Heading title="Wallet & packages" detail="Buy credits and review organization balances."/><Common.ErrorText error={error}/><div className="mb-5 grid gap-3 sm:grid-cols-3">{[['Available credits',wallet?.balance_credits??'—'],['Purchased',wallet?.credits_purchased??'—'],['Used',wallet?.credits_used??'—']].map(([label,value])=><article className="rounded-xl border p-4" key={label}><p className="text-sm text-slate-500">{label}</p><strong className="mt-1 block text-2xl">{value}</strong></article>)}</div><h3 className="mb-2 font-semibold">Available packages</h3><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{packages.map(item=><article className="rounded-xl border p-4" key={item.id}><h4 className="font-semibold">{item.name}</h4><p className="text-sm text-slate-500">{item.description}</p><p className="my-2 text-lg font-semibold">{Common.money(item.price_minor,item.currency)} · {item.credits} credits</p><button className={Common.buttonClass} disabled={busy} onClick={()=>setPendingPackage(item)}>Buy package</button></article>)}</div><h3 className="mb-2 mt-6 font-semibold">Wallet transactions</h3><Common.DataTable busy={busy} empty={!transactions.length} headings={['Type','Credit change','Balance after','Date']}><>{transactions.map(tx=><tr key={tx.id}><td>{tx.type}</td><td>{tx.credits_delta}</td><td>{tx.balance_after}</td><td>{new Date(tx.created_at).toLocaleString()}</td></tr>)}</></Common.DataTable><Common.Pager page={transactionPage} lastPage={transactionLastPage} perPage={transactionPerPage} setPage={(next)=>void load(next)} setPerPage={(size)=>{setTransactionPerPage(size);setTransactionPage(1);}}/><h3 className="mb-2 mt-6 font-semibold">Payment history</h3><Common.DataTable busy={busy} empty={!payments.length} headings={['Package','Amount','Status','Date']}><>{payments.map(p=><tr key={p.id}><td>{p.package_name}</td><td>{Common.money(p.amount_minor,p.currency)}</td><td><Common.StatusBadge value={p.status}/></td><td>{new Date(p.created_at).toLocaleDateString()}</td></tr>)}</></Common.DataTable><Common.ConfirmationDialog description={pendingPackage ? `Continue to checkout for ${pendingPackage.name} at ${Common.money(pendingPackage.price_minor, pendingPackage.currency)}?` : ''} onCancel={()=>setPendingPackage(null)} onConfirm={()=>{if(pendingPackage)void checkout(pendingPackage);setPendingPackage(null);}} open={Boolean(pendingPackage)} title="Confirm package purchase" confirmLabel="Continue to checkout" busy={busy}/></>;
}
