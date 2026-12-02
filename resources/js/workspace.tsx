import { FormEvent, useCallback, useEffect, useState } from 'react';
import type { Agent, Organization, Package, PaginatedResponse, Payment } from './types';
import type { Campaign, DashboardSummary, FinanceCall } from './lib/console';
import { workspaceApi, type AuditLogEntry, type CampaignContact, type CampaignDetail, type CampaignProgress, type FinanceOrganization, type FinanceSeriesPoint, type GatewaySettings, type OrganizationInvitation, type OrganizationMember, type OrganizationSummary, type Wallet, type WalletTransaction } from './lib/workspace';
import type { User } from './types/api';

type Section = 'Overview' | 'Organizations' | 'Agents' | 'Packages' | 'Payments' | 'Gateway' | 'Finance' | 'Campaigns' | 'Wallet' | 'Audit log';
type SectionProps = { user: User; notify: (message: string, error?: boolean) => void; organizationId?: string };
const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';
const buttonClass = 'rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-50';
const secondaryButton = 'rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50';

export function Workspace({ user, onSignOut }: { user: User; onSignOut: () => void }) {
    const sections: Section[] = user.account_type === 'organization'
        ? ['Wallet', 'Campaigns', 'Payments']
        : [
            'Overview', 'Organizations', 'Agents',
            ...(user.role === 'super_admin' ? ['Packages' as const, 'Gateway' as const, 'Audit log' as const] : []),
            ...(user.role === 'super_admin' || user.role === 'finance' ? ['Payments' as const, 'Finance' as const] : []),
            ...(user.role === 'super_admin' || user.role === 'support' ? ['Campaigns' as const] : []),
        ];
    const [section, setSection] = useState<Section>(sections[0]);
    const [organizationId, setOrganizationId] = useState(user.organizations?.[0]?.id ?? '');
    const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(() => {
        if (window.location.pathname === '/checkout/success') return { text: 'Checkout completed. Wallet credits appear after Stripe confirms the payment.', error: false };
        if (window.location.pathname === '/checkout/cancel') return { text: 'Checkout was cancelled. No credits were charged.', error: false };
        return null;
    });
    const notify = (text: string, error = false): void => setNotice({ text, error });

    useEffect(() => {
        if (!sections.includes(section)) setSection(sections[0]);
    }, [user.role, user.account_type]);

    const props = { user, notify, organizationId };
    return <main className="min-h-screen bg-slate-50 text-slate-900">
        <div className="border-b border-slate-200 bg-white px-5 py-4"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-indigo-600">Call Force AI</p><h1 className="text-xl font-semibold">{user.account_type === 'staff' ? 'Operations console' : 'Organization workspace'}</h1></div><div className="flex flex-wrap items-center gap-4">{user.account_type === 'organization' && (user.organizations?.length ?? 0) > 1 && <label className="text-sm">Organization<select aria-label="Current organization" className={`${inputClass} mt-1`} onChange={(event) => setOrganizationId(event.target.value)} value={organizationId}>{user.organizations?.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}</select></label>}<p className="text-sm text-slate-600">{user.name} · {user.role.replaceAll('_', ' ')}</p><button className={secondaryButton} onClick={onSignOut} type="button">Sign out</button></div></div></div>
        <div className="mx-auto grid max-w-7xl gap-5 px-5 py-6 md:grid-cols-[190px_1fr]">
            <nav aria-label="Main navigation" className="flex gap-2 overflow-x-auto md:flex-col">{sections.map((item) => <button aria-current={section === item ? 'page' : undefined} className={`rounded-lg px-3 py-2 text-left text-sm font-medium ${section === item ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'}`} key={item} onClick={() => setSection(item)} type="button">{item}</button>)}</nav>
            <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                {notice && <div className={`mb-4 flex items-center justify-between rounded-lg px-3 py-2 text-sm ${notice.error ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`} role={notice.error ? 'alert' : 'status'}>{notice.text}<button aria-label="Dismiss message" onClick={() => setNotice(null)} type="button">×</button></div>}
                {section === 'Overview' && <OverviewPage {...props} />}
                {section === 'Organizations' && <OrganizationsPage {...props} />}
                {section === 'Agents' && <AgentsPage {...props} />}
                {section === 'Packages' && <PackagesPage {...props} />}
                {section === 'Payments' && <PaymentsPage {...props} />}
                {section === 'Gateway' && <GatewayPage {...props} />}
                {section === 'Finance' && <FinancePage {...props} />}
                {section === 'Campaigns' && <CampaignsPage {...props} />}
                {section === 'Wallet' && <WalletPage {...props} />}
                {section === 'Audit log' && <AuditLogPage />}
            </section>
        </div>
    </main>;
}

function Heading({ title, detail, action }: { title: string; detail?: string; action?: React.ReactNode }) {
    return <div className="mb-5 flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-xl font-semibold">{title}</h2>{detail && <p className="mt-1 text-sm text-slate-500">{detail}</p>}</div>{action}</div>;
}

function ErrorText({ error }: { error: string }) {
    return error ? <p className="my-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p> : null;
}

function Loading({ busy, empty }: { busy: boolean; empty: boolean }) {
    if (busy) return <p className="py-8 text-center text-sm text-slate-500" role="status">Loading…</p>;
    if (empty) return <p className="py-8 text-center text-sm text-slate-500">No records match these filters.</p>;
    return null;
}

function Pager({ page, lastPage, setPage }: { page: number; lastPage: number; setPage: (page: number) => void }) {
    return <div className="mt-4 flex items-center justify-between text-sm"><span>Page {page} of {Math.max(1, lastPage)}</span><div className="flex gap-2"><button className={secondaryButton} disabled={page <= 1} onClick={() => setPage(page - 1)} type="button">Previous</button><button className={secondaryButton} disabled={page >= lastPage} onClick={() => setPage(page + 1)} type="button">Next</button></div></div>;
}

function message(reason: unknown): string { return reason instanceof Error ? reason.message : 'The request could not be completed.'; }
function money(minor: number, currency = 'INR'): string { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(minor / 100); }

function OverviewPage({ user }: SectionProps) {
    const [summary, setSummary] = useState<DashboardSummary | null>(null);
    const [series, setSeries] = useState<FinanceSeriesPoint[]>([]);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState('');
    useEffect(() => {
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
            } catch (reason) { if (mounted) setError(message(reason)); }
            finally { if (mounted) setBusy(false); }
        };
        void load(); return () => { mounted = false; };
    }, [user]);
    const cards = summary ? [
        ['Active organizations', summary.organizations.active], ['Inactive organizations', summary.organizations.inactive],
        ...(summary.organizations.suspended > 0 ? [['Suspended organizations', summary.organizations.suspended]] : []),
        ['Active agents', summary.active_agents], ['Calls this month', summary.calls_this_month],
        ...(summary.finance_this_month ? [['Revenue this month', money(summary.finance_this_month.revenue_minor)], ['Cost this month', money(summary.finance_this_month.cost_minor)], ['Profit this month', money(summary.finance_this_month.profit_minor)]] : []),
    ] : [];
    return <><Heading title="Overview" detail="Current platform activity and finance performance."/><ErrorText error={error}/>{busy ? <Loading busy empty={false}/> : <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label, value]) => <article className="rounded-xl border border-slate-200 p-4" key={String(label)}><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-2xl font-semibold">{value}</p></article>)}</div>
        {series.length > 0 && <FinanceChart points={series}/>}
    </>}</>;
}

function FinanceChart({ points }: { points: FinanceSeriesPoint[] }) {
    const maximum = Math.max(1, ...points.flatMap((point) => [point.revenue_minor, point.cost_minor]));
    const line = (field: 'revenue_minor' | 'cost_minor') => points.map((point, index) => `${(index / Math.max(1, points.length - 1)) * 100},${100 - (point[field] / maximum) * 90}`).join(' ');
    return <section className="mt-6 rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Revenue vs cost · last 12 months</h3><p className="text-xs text-slate-500"><span className="mr-3 text-indigo-600">● Revenue</span><span className="text-rose-600">● Cost</span></p></div><svg aria-label="Monthly revenue and cost line chart" className="mt-4 h-52 w-full overflow-visible" role="img" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline fill="none" points={line('revenue_minor')} stroke="#4f46e5" strokeWidth="2" vectorEffect="non-scaling-stroke"/><polyline fill="none" points={line('cost_minor')} stroke="#e11d48" strokeWidth="2" vectorEffect="non-scaling-stroke"/></svg><div className="grid grid-cols-6 gap-1 text-center text-[10px] text-slate-500 sm:grid-cols-12">{points.map((point) => <span key={point.month}>{point.month.slice(5)}</span>)}</div></section>;
}

function OrganizationsPage({ user, notify }: SectionProps) {
    const canManage = user.role === 'super_admin' || user.role === 'support';
    const [search, setSearch] = useState(''); const [status, setStatus] = useState(''); const [from, setFrom] = useState(''); const [to, setTo] = useState('');
    const [sms, setSms] = useState(''); const [transfer, setTransfer] = useState(''); const [memory, setMemory] = useState(''); const [page, setPage] = useState(1);
    const [selected, setSelected] = useState<string[]>([]); const [editing, setEditing] = useState<Organization | null>(null); const [detail, setDetail] = useState<OrganizationSummary | null>(null);
    const [members, setMembers] = useState<OrganizationMember[]>([]); const [invitations, setInvitations] = useState<OrganizationInvitation[]>([]); const [inviteEmail, setInviteEmail] = useState(''); const [inviteRole, setInviteRole] = useState<'admin'|'member'>('admin'); const [acceptUrl, setAcceptUrl] = useState('');
    const [form, setForm] = useState<Record<string, string | boolean>>({ code: '', slug: '', name: '', email: '', phone: '', currency: 'INR', max_concurrent_calls: '3', status: 'active', sms_enabled: false, call_transfer_enabled: false, caller_memory_enabled: false });
    const [formOpen, setFormOpen] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [result, setResult] = useState<PaginatedResponse<Organization> | null>(null);
    const load = useCallback(async (pageNumber = page) => { setBusy(true); setError(''); try { const params = { search, status, created_from: from, created_to: to, sms_enabled: sms, call_transfer_enabled: transfer, caller_memory_enabled: memory, page: pageNumber, per_page: 15 }; const response = await workspaceApi.organizations(params); setResult(response); setPage(response.meta?.current_page ?? pageNumber); } catch (reason) { setError(message(reason)); } finally { setBusy(false); } }, [search, status, from, to, sms, transfer, memory, page]);
    useEffect(() => { void load(1); }, [search, status, from, to, sms, transfer, memory]);
    const startEdit = (item?: Organization) => { setEditing(item ?? null); setForm(item ? { code: item.code, slug: item.slug, name: item.name, email: item.email, phone: item.phone, currency: item.currency, max_concurrent_calls: String(item.max_concurrent_calls), status: item.status, sms_enabled: item.features.sms_enabled, call_transfer_enabled: item.features.call_transfer_enabled, caller_memory_enabled: item.features.caller_memory_enabled } : { code: '', slug: '', name: '', email: '', phone: '', currency: 'INR', max_concurrent_calls: '3', status: 'active', sms_enabled: false, call_transfer_enabled: false, caller_memory_enabled: false }); setFormOpen(true); };
    const save = async (event: FormEvent) => { event.preventDefault(); setBusy(true); try { await workspaceApi.saveOrganization({ ...form, max_concurrent_calls: Number(form.max_concurrent_calls) }, editing?.id); notify(editing ? 'Organization updated.' : 'Organization created.'); setFormOpen(false); await load(); } catch (reason) { setError(message(reason)); } finally { setBusy(false); } };
    const bulk = async (action: 'activate' | 'deactivate' | 'delete') => { if (!selected.length || (action === 'delete' && !window.confirm(`Soft-delete ${selected.length} organization(s)?`))) return; setBusy(true); try { const response = await workspaceApi.bulkOrganizations(action, selected); notify(`${response.data.filter((item) => item.success).length} of ${selected.length} organizations processed.`); setSelected([]); await load(); } catch (reason) { setError(message(reason)); } finally { setBusy(false); } };
    return <><Heading title="Organizations" detail="Search, filter, manage and export organization accounts." action={<div className="flex gap-2"><button className={secondaryButton} disabled={busy} onClick={() => void workspaceApi.exportOrganizations({ search, status, created_from: from, created_to: to, sms_enabled: sms, call_transfer_enabled: transfer, caller_memory_enabled: memory }).catch((e) => setError(message(e)))} type="button">Export CSV</button>{canManage && <button className={buttonClass} onClick={() => startEdit()} type="button">Add organization</button>}</div>}/>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <input aria-label="Search organizations" className={inputClass} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email or code" value={search} />
            <select aria-label="Status filter" className={inputClass} onChange={(event) => setStatus(event.target.value)} value={status}><option value="">All statuses</option><option>active</option><option>inactive</option><option>suspended</option></select>
            <input aria-label="Created from" className={inputClass} onChange={(event) => setFrom(event.target.value)} type="date" value={from} />
            <input aria-label="Created to" className={inputClass} onChange={(event) => setTo(event.target.value)} type="date" value={to} />
            {[
                { label: 'SMS', value: sms, update: setSms },
                { label: 'Call transfer', value: transfer, update: setTransfer },
                { label: 'Caller memory', value: memory, update: setMemory },
            ].map((filter) => <select aria-label={`${filter.label} filter`} className={inputClass} key={filter.label} onChange={(event) => filter.update(event.target.value)} value={filter.value}><option value="">{filter.label}: any</option><option value="true">Enabled</option><option value="false">Disabled</option></select>)}
        </div>
        <ErrorText error={error}/>{canManage && selected.length > 0 && <div className="my-3 flex flex-wrap items-center gap-2 text-sm"><span>{selected.length} selected</span><button className={secondaryButton} onClick={() => void bulk('activate')}>Activate</button><button className={secondaryButton} onClick={() => void bulk('deactivate')}>Deactivate</button><button className="rounded-lg border border-rose-300 px-3 py-2 text-sm text-rose-700" onClick={() => void bulk('delete')}>Soft delete</button></div>}
        {formOpen && <form className="my-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2" onSubmit={(event) => void save(event)}><h3 className="font-semibold sm:col-span-2">{editing ? 'Edit organization' : 'New organization'}</h3>{[['code','Code'],['slug','Slug'],['name','Name'],['email','Email'],['phone','Phone'],['currency','Currency'],['max_concurrent_calls','Call concurrency']].map(([key,label]) => <label className="text-sm" key={key}>{label}<input className={`${inputClass} mt-1`} onChange={(e) => setForm({ ...form, [key]: e.target.value })} required value={String(form[key] ?? '')}/></label>)}<label className="text-sm">Status<select className={`${inputClass} mt-1`} onChange={(e) => setForm({ ...form, status: e.target.value })} value={String(form.status)}><option>active</option><option>inactive</option><option>suspended</option></select></label>{(['sms_enabled','call_transfer_enabled','caller_memory_enabled'] as const).map((key) => <label className="flex items-center gap-2 text-sm" key={key}><input checked={Boolean(form[key])} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} type="checkbox"/>{key.replaceAll('_',' ')}</label>)}<div className="flex gap-2 sm:col-span-2"><button className={buttonClass} disabled={busy}>Save</button><button className={secondaryButton} onClick={() => setFormOpen(false)} type="button">Cancel</button></div></form>}
        <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-xs uppercase text-slate-500"><tr><th className="p-3"><input aria-label="Select all on page" checked={Boolean(result?.data.length) && selected.length === (result?.data.length ?? 0)} onChange={(e) => setSelected(e.target.checked ? result?.data.map((o) => o.id) ?? [] : [])} type="checkbox"/></th>{['Organization','Code','Email','Agents','Status','Actions'].map((heading) => <th className="p-3" key={heading}>{heading}</th>)}</tr></thead><tbody className="divide-y">{result?.data.map((organization) => <tr key={organization.id}><td className="p-3"><input aria-label={`Select ${organization.name}`} checked={selected.includes(organization.id)} onChange={(e) => setSelected(e.target.checked ? [...selected, organization.id] : selected.filter((id) => id !== organization.id))} type="checkbox"/></td><td className="p-3 font-medium">{organization.name}</td><td className="p-3">{organization.code}</td><td className="p-3">{organization.email}</td><td className="p-3">{organization.agents_count ?? '—'}</td><td className="p-3">{organization.status}</td><td className="p-3"><div className="flex flex-wrap gap-1"><button className={secondaryButton} onClick={() => { setDetail(null); setAcceptUrl(''); void Promise.all([workspaceApi.organizationSummary(organization.id), workspaceApi.organizationUsers(organization.id)]).then(([summary, access]) => { setDetail(summary.data); setMembers(access.data.members); setInvitations(access.data.invitations); }).catch((e) => setError(message(e))); }}>Details</button>{canManage && <><button className={secondaryButton} onClick={() => startEdit(organization)}>Edit</button><button className={secondaryButton} onClick={() => void workspaceApi.organizationAction(organization.id, organization.status === 'active' ? 'deactivate' : 'activate').then(() => load()).catch((e) => setError(message(e)))}>{organization.status === 'active' ? 'Deactivate' : 'Activate'}</button></>}</div></td></tr>)}</tbody></table><Loading busy={busy} empty={!busy && (result?.data.length ?? 0) === 0}/></div>
        {result && <Pager page={result.meta?.current_page ?? page} lastPage={result.meta?.last_page ?? 1} setPage={(value) => void load(value)}/>}
        {detail && <section className="mt-5 rounded-xl border border-slate-200 p-4"><Heading title={detail.organization.name} detail={`${detail.organization.email} · ${detail.organization.status}`}/><p className="text-sm">Agents: {detail.agents.map((agent) => agent.name).join(', ') || 'None'}</p>{detail.wallet && <p className="mt-2 text-sm">Wallet balance: {detail.wallet.balance_credits} credits · {detail.wallet.transactions.length} recent transactions</p>}<h3 className="mb-2 mt-5 font-semibold">Organization access</h3><DataTable busy={false} empty={!members.length} headings={['Name','Email','Role','Access','Action']}><>{members.map((member) => <tr key={member.id}><td className="p-3">{member.name}</td><td className="p-3">{member.email}</td><td className="p-3">{member.role}</td><td className="p-3">{member.membership_status}</td><td className="p-3">{user.role === 'super_admin' && <button className={secondaryButton} onClick={() => { if (confirm(`Revoke access for ${member.email}?`)) void workspaceApi.removeOrganizationMember(detail.organization.id, member.id).then(() => workspaceApi.organizationUsers(detail.organization.id)).then((r) => setMembers(r.data.members)).catch((e) => setError(message(e))); }}>Revoke</button>}</td></tr>)}</></DataTable>{user.role === 'super_admin' && <><form className="my-4 flex flex-wrap gap-2" onSubmit={(event) => { event.preventDefault(); void workspaceApi.inviteOrganizationUser(detail.organization.id, inviteEmail, inviteRole).then((r) => { setAcceptUrl(r.data.accept_url); setInviteEmail(''); notify('Invitation created. Copy the acceptance link.'); return workspaceApi.organizationUsers(detail.organization.id); }).then((r) => setInvitations(r.data.invitations)).catch((e) => setError(message(e))); }}><input aria-label="Invite email" className={`${inputClass} max-w-sm`} onChange={(event) => setInviteEmail(event.target.value)} required type="email" value={inviteEmail}/><select aria-label="Invitation role" className={`${inputClass} max-w-40`} onChange={(event) => setInviteRole(event.target.value as 'admin'|'member')} value={inviteRole}><option value="admin">Admin</option><option value="member">Member</option></select><button className={secondaryButton}>Create invitation</button></form>{acceptUrl && <p className="break-all rounded bg-emerald-50 p-3 text-sm">Invitation link: <a className="text-indigo-700 underline" href={acceptUrl}>{acceptUrl}</a></p>}<h4 className="mb-2 mt-4 font-medium">Pending invitations</h4><DataTable busy={false} empty={!invitations.length} headings={['Email','Role','Expires','Actions']}><>{invitations.map((invitation) => <tr key={invitation.id}><td className="p-3">{invitation.email}</td><td className="p-3">{invitation.role}</td><td className="p-3">{new Date(invitation.expires_at).toLocaleString()}</td><td className="p-3"><button className={secondaryButton} onClick={() => void workspaceApi.reissueInvitation(detail.organization.id, invitation.id).then((r) => { setAcceptUrl(r.data.accept_url); return workspaceApi.organizationUsers(detail.organization.id); }).then((r) => setInvitations(r.data.invitations)).catch((e) => setError(message(e)))}>Reissue</button> <button className={secondaryButton} onClick={() => void workspaceApi.revokeInvitation(detail.organization.id, invitation.id).then(() => workspaceApi.organizationUsers(detail.organization.id)).then((r) => setInvitations(r.data.invitations)).catch((e) => setError(message(e)))}>Revoke</button></td></tr>)}</></DataTable></>}</section>}
    </>;
}

function AgentsPage({ user, notify }: SectionProps) {
    const canManage = user.role === 'super_admin' || user.role === 'support';
    const [orgs, setOrgs] = useState<Organization[]>([]); const [organizationId, setOrganizationId] = useState(''); const [status, setStatus] = useState(''); const [direction, setDirection] = useState(''); const [type, setType] = useState(''); const [search, setSearch] = useState(''); const [page, setPage] = useState(1);
    const [result, setResult] = useState<PaginatedResponse<Agent> | null>(null); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [formOpen, setFormOpen] = useState(false); const [editing, setEditing] = useState<Agent | null>(null);
    const [form, setForm] = useState<Record<string, string | boolean>>({ organization_id: '', code: '', name: '', phone_e164: '', voice_provider: 'demo', voice_id: '', voice_name: '', languages: 'en', call_direction: 'outbound', call_type: 'web', status: 'active', caller_memory_enabled: false, call_transfer_enabled: false, transfer_phone_e164: '' });
    useEffect(() => { void workspaceApi.organizations({ per_page: 100 }).then((r) => setOrgs(r.data)).catch((e) => setError(message(e))); }, []);
    const load = useCallback(async (pageNum = page) => { setBusy(true); try { const response = await workspaceApi.agents({ organization_id: organizationId, status, call_direction: direction, call_type: type, search, page: pageNum, per_page: 15 }); setResult(response); setPage(response.meta?.current_page ?? pageNum); } catch (e) { setError(message(e)); } finally { setBusy(false); } }, [organizationId, status, direction, type, search, page]);
    useEffect(() => { void load(1); }, [organizationId, status, direction, type, search]);
    const open = (agent?: Agent) => { setEditing(agent ?? null); setForm(agent ? { organization_id: agent.organization_id, code: agent.code, name: agent.name, phone_e164: agent.phone_e164 ?? '', voice_provider: agent.voice.provider ?? '', voice_id: agent.voice.id ?? '', voice_name: agent.voice.name ?? '', languages: agent.languages.join(', '), call_direction: agent.call_direction, call_type: agent.call_type, status: agent.status, caller_memory_enabled: agent.caller_memory_enabled, call_transfer_enabled: agent.call_transfer_enabled, transfer_phone_e164: agent.transfer_phone_e164 ?? '' } : { organization_id: '', code: '', name: '', phone_e164: '', voice_provider: 'demo', voice_id: '', voice_name: '', languages: 'en', call_direction: 'outbound', call_type: 'web', status: 'active', caller_memory_enabled: false, call_transfer_enabled: false, transfer_phone_e164: '' }); setFormOpen(true); };
    const save = async (event: FormEvent) => { event.preventDefault(); setBusy(true); try { await workspaceApi.saveAgent({ ...form, languages: String(form.languages).split(',').map((x) => x.trim()).filter(Boolean) }, editing?.id); notify('Agent saved.'); setFormOpen(false); await load(); } catch (e) { setError(message(e)); } finally { setBusy(false); } };
    return <><Heading title="Agents" detail="Filter and manage voice agent configurations." action={canManage && <button className={buttonClass} onClick={() => open()} type="button">Add agent</button>}/><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5"><input aria-label="Search agents" className={inputClass} onChange={(e) => setSearch(e.target.value)} placeholder="Search agents" value={search}/><select aria-label="Organization filter" className={inputClass} onChange={(e) => setOrganizationId(e.target.value)} value={organizationId}><option value="">All organizations</option>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select><select aria-label="Status filter" className={inputClass} onChange={(e) => setStatus(e.target.value)} value={status}><option value="">All statuses</option>{['active','inactive','draft'].map((s) => <option key={s}>{s}</option>)}</select><select aria-label="Direction filter" className={inputClass} onChange={(e) => setDirection(e.target.value)} value={direction}><option value="">All directions</option>{['inbound','outbound','both'].map((s) => <option key={s}>{s}</option>)}</select><select aria-label="Call type filter" className={inputClass} onChange={(e) => setType(e.target.value)} value={type}><option value="">All call types</option><option>sip</option><option>web</option></select></div><ErrorText error={error}/>{canManage && formOpen && <form className="my-4 grid gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-3" onSubmit={(e) => void save(e)}><h3 className="font-semibold sm:col-span-3">{editing ? 'Edit agent' : 'New agent'}</h3><label className="text-sm">Organization<select className={`${inputClass} mt-1`} onChange={(e) => setForm({ ...form, organization_id: e.target.value })} required value={String(form.organization_id)}><option value="">Choose</option>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>{[['code','Code'],['name','Name'],['phone_e164','Phone E.164'],['voice_provider','Voice provider'],['voice_id','Voice ID'],['voice_name','Voice name'],['languages','Languages (comma separated)'],['transfer_phone_e164','Transfer phone']].map(([key,label]) => <label className="text-sm" key={key}>{label}<input className={`${inputClass} mt-1`} onChange={(e) => setForm({ ...form, [key]: e.target.value })} required={['code','name'].includes(key)} value={String(form[key] ?? '')}/></label>)}<label className="text-sm">Direction<select className={`${inputClass} mt-1`} onChange={(e) => setForm({ ...form, call_direction: e.target.value })} value={String(form.call_direction)}>{['inbound','outbound','both'].map((s) => <option key={s}>{s}</option>)}</select></label><label className="text-sm">Call type<select className={`${inputClass} mt-1`} onChange={(e) => setForm({ ...form, call_type: e.target.value })} value={String(form.call_type)}><option>web</option><option>sip</option></select></label><label className="text-sm">Status<select className={`${inputClass} mt-1`} onChange={(e) => setForm({ ...form, status: e.target.value })} value={String(form.status)}>{['active','inactive','draft'].map((s) => <option key={s}>{s}</option>)}</select></label>{(['caller_memory_enabled','call_transfer_enabled'] as const).map((key) => <label className="flex items-center gap-2 text-sm" key={key}><input checked={Boolean(form[key])} onChange={(e) => setForm({ ...form, [key]: e.target.checked })} type="checkbox"/>{key.replaceAll('_',' ')}</label>)}<div className="flex gap-2 sm:col-span-3"><button className={buttonClass} disabled={busy}>Save</button><button className={secondaryButton} onClick={() => setFormOpen(false)} type="button">Cancel</button></div></form>}
        <ErrorText error={error}/><DataTable busy={busy} empty={!result?.data.length} headings={['Name','Code','Organization','Direction','Type','Status','Actions']}><>{result?.data.map((agent) => <tr key={agent.id}><td className="p-3">{agent.name}</td><td className="p-3">{agent.code}</td><td className="p-3">{agent.organization?.name}</td><td className="p-3">{agent.call_direction}</td><td className="p-3">{agent.call_type}</td><td className="p-3">{agent.status}</td><td className="p-3"><div className="flex gap-2">{canManage && <><button className={secondaryButton} onClick={() => open(agent)}>Edit</button><button className={secondaryButton} onClick={() => { if (window.confirm(`Delete ${agent.name}?`)) void workspaceApi.deleteAgent(agent.id).then(() => load()).catch((e) => setError(message(e))); }}>Delete</button></>}</div></td></tr>)}</></DataTable>{result && <Pager page={page} lastPage={result.meta?.last_page ?? 1} setPage={(p) => void load(p)}/>}</>;
}

function DataTable({ headings, busy, empty, children }: { headings: string[]; busy: boolean; empty: boolean; children: React.ReactNode }) {
    return <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-xs uppercase text-slate-500"><tr>{headings.map((heading) => <th className="p-3" key={heading}>{heading}</th>)}</tr></thead><tbody className="divide-y">{children}</tbody></table><Loading busy={busy} empty={!busy && empty}/></div>;
}

function PackagesPage({ notify }: SectionProps) {
    const [packages, setPackages] = useState<Package[]>([]); const [payments, setPayments] = useState<Payment[]>([]); const [paymentPage, setPaymentPage] = useState(1); const [paymentLastPage, setPaymentLastPage] = useState(1); const [form, setForm] = useState<Record<string, string>>({ code: '', name: '', description: '', price_minor: '0', currency: 'INR', credits: '100', validity_days: '365', status: 'active', sort_order: '0' }); const [editing, setEditing] = useState<string>(); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
    const load = useCallback(async (page = paymentPage) => { setBusy(true); try { const [p,h] = await Promise.all([workspaceApi.packages(true), workspaceApi.payments(true, page)]); setPackages(p.data); setPayments(h.data); setPaymentPage(h.meta?.current_page ?? page); setPaymentLastPage(h.meta?.last_page ?? 1); } catch (e) { setError(message(e)); } finally { setBusy(false); } }, [paymentPage]); useEffect(() => { void load(); }, [load]);
    const save = async (event: FormEvent) => { event.preventDefault(); setBusy(true); try { await workspaceApi.savePackage({ ...form, price_minor: Number(form.price_minor), credits: Number(form.credits), validity_days: form.validity_days ? Number(form.validity_days) : null, sort_order: Number(form.sort_order) }, editing); notify('Package saved.'); setForm({ code: '', name: '', description: '', price_minor: '0', currency: 'INR', credits: '100', validity_days: '365', status: 'active', sort_order: '0' }); setEditing(undefined); await load(); } catch (e) { setError(message(e)); } finally { setBusy(false); } };
    return <><Heading title="Packages & purchases" detail="Manage credit offers and review purchase history."/><ErrorText error={error}/><form className="grid gap-2 rounded-xl bg-slate-50 p-4 sm:grid-cols-4" onSubmit={(e) => void save(e)}><h3 className="font-semibold sm:col-span-4">{editing ? 'Edit package' : 'Create package'}</h3>{[['code','Code'],['name','Name'],['price_minor','Price (minor units)'],['currency','Currency'],['credits','Credits'],['validity_days','Validity (days)'],['sort_order','Sort order']].map(([key,label]) => <label className="text-sm" key={key}>{label}<input className={`${inputClass} mt-1`} onChange={(e) => setForm({ ...form, [key]: e.target.value })} required={!['validity_days'].includes(key)} value={form[key]}/></label>)}<label className="text-sm">Status<select className={`${inputClass} mt-1`} onChange={(e) => setForm({ ...form, status: e.target.value })} value={form.status}><option>active</option><option>inactive</option></select></label><label className="text-sm sm:col-span-3">Description<input className={`${inputClass} mt-1`} onChange={(e) => setForm({ ...form, description: e.target.value })} value={form.description}/></label><div className="flex items-end gap-2"><button className={buttonClass} disabled={busy}>Save package</button>{editing && <button className={secondaryButton} onClick={() => setEditing(undefined)} type="button">Cancel</button>}</div></form><h3 className="mt-6 font-semibold">Packages</h3><DataTable busy={busy} empty={!packages.length} headings={['Name','Price','Credits','Status','Actions']}><>{packages.map((item) => <tr key={item.id}><td className="p-3">{item.name} <span className="text-slate-500">({item.code})</span></td><td className="p-3">{money(item.price_minor,item.currency)}</td><td className="p-3">{item.credits}</td><td className="p-3">{item.status}</td><td className="p-3"><button className={secondaryButton} onClick={() => { setEditing(item.id); setForm({ ...form, code: item.code, name: item.name, description: item.description ?? '', price_minor: String(item.price_minor), currency: item.currency, credits: String(item.credits), validity_days: String(item.validity_days ?? ''), status: item.status, sort_order: String(item.sort_order) }); }}>Edit</button> <button className={secondaryButton} onClick={() => { if (confirm(`Delete ${item.name}?`)) void workspaceApi.deletePackage(item.id).then(() => load()).catch((e) => setError(message(e))); }}>Delete</button></td></tr>)}</></DataTable><h3 className="mt-6 font-semibold">Purchase history</h3><DataTable busy={busy} empty={!payments.length} headings={['Package','Amount','Credits','Status','Date']}><>{payments.map((payment) => <tr key={payment.id}><td className="p-3">{payment.package_name}</td><td className="p-3">{money(payment.amount_minor,payment.currency)}</td><td className="p-3">{payment.credits}</td><td className="p-3">{payment.status}</td><td className="p-3">{new Date(payment.created_at).toLocaleDateString()}</td></tr>)}</></DataTable><Pager page={paymentPage} lastPage={paymentLastPage} setPage={(next) => void load(next)}/></>;
}

function PaymentsPage({ user, organizationId }: SectionProps) {
    const admin = user.account_type === 'staff'; const [payments, setPayments] = useState<Payment[]>([]); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [page,setPage]=useState(1); const [lastPage,setLastPage]=useState(1);
    const load = useCallback(async (pageNumber=page) => { setBusy(true); try { const result = await workspaceApi.payments(admin,pageNumber,organizationId); setPayments(result.data); setPage(result.meta?.current_page??pageNumber); setLastPage(result.meta?.last_page??1); } catch (e) { setError(message(e)); } finally { setBusy(false); } }, [admin,page,organizationId]); useEffect(() => { void load(); }, [load]);
    return <><Heading title="Payment history" detail={admin ? 'Recent organization purchases.' : 'Your purchases and checkout status.'} action={admin && <button className={secondaryButton} onClick={() => void workspaceApi.exportPayments().catch((e) => setError(message(e)))} type="button">Export CSV</button>}/><ErrorText error={error}/><DataTable busy={busy} empty={!payments.length} headings={['Package','Amount','Credits','Provider','Status','Paid at']}><>{payments.map((payment) => <tr key={payment.id}><td className="p-3">{payment.package_name}</td><td className="p-3">{money(payment.amount_minor,payment.currency)}</td><td className="p-3">{payment.credits}</td><td className="p-3">{payment.provider}</td><td className="p-3">{payment.status}</td><td className="p-3">{payment.paid_at ? new Date(payment.paid_at).toLocaleString() : '—'}</td></tr>)}</></DataTable><Pager page={page} lastPage={lastPage} setPage={(next)=>void load(next)}/></>;
}

function GatewayPage({ notify }: SectionProps) {
    const [gateway, setGateway] = useState<GatewaySettings | null>(null); const [form, setForm] = useState<Record<string, string | boolean>>({ provider: 'stripe', environment: 'test', publishable_key: '', secret_key: '', webhook_secret: '', is_active: false }); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
    useEffect(() => { void workspaceApi.gateway().then((r) => { setGateway(r.data); if (r.data) setForm({ provider: r.data.provider, environment: r.data.environment, publishable_key: r.data.publishable_key ?? '', secret_key: '', webhook_secret: '', is_active: r.data.is_active }); }).catch((e) => setError(message(e))); }, []);
    const save = async (event: FormEvent) => { event.preventDefault(); setBusy(true); try { const payload = Object.fromEntries(Object.entries(form).filter(([key,value]) => !['secret_key','webhook_secret'].includes(key) || value !== '')); const result = await workspaceApi.saveGateway(payload); setGateway(result.data); setForm({ ...form, secret_key: '', webhook_secret: '' }); notify('Payment gateway settings saved.'); } catch (e) { setError(message(e)); } finally { setBusy(false); } };
    return <><Heading title="Payment gateway" detail="Configure the provider. Secret values are write-only."/><ErrorText error={error}/><form className="max-w-2xl space-y-3" onSubmit={(e) => void save(e)}><label className="block text-sm">Provider<select className={`${inputClass} mt-1`} onChange={(e) => setForm({ ...form, provider: e.target.value })} value={String(form.provider)}><option value="stripe">Stripe</option></select></label><label className="block text-sm">Environment<select className={`${inputClass} mt-1`} onChange={(e) => setForm({ ...form, environment: e.target.value })} value={String(form.environment)}><option>test</option><option>live</option></select></label>{[['publishable_key','Publishable key'],['secret_key','Secret key'],['webhook_secret','Webhook secret']].map(([key,label]) => <label className="block text-sm" key={key}>{label}<input autoComplete="off" className={`${inputClass} mt-1`} onChange={(e) => setForm({ ...form, [key]: e.target.value })} type="password" value={String(form[key] ?? '')}/></label>)}{gateway && <p className="text-sm text-slate-600">Saved key ending {gateway.key_last_four ?? '—'} · Secret set: {gateway.has_secret_key ? 'yes' : 'no'} · Webhook secret set: {gateway.has_webhook_secret ? 'yes' : 'no'}</p>}<label className="flex items-center gap-2 text-sm"><input checked={Boolean(form.is_active)} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} type="checkbox"/>Use this provider for new checkouts</label><button className={buttonClass} disabled={busy}>Save settings</button></form></>;
}

function FinancePage(_props: SectionProps) {
    const [filters, setFilters] = useState<Record<string, string>>({ organization_id: '', agent_id: '', status: '', from: '', to: '', result: '' });
    const [calls, setCalls] = useState<FinanceCall[]>([]);
    const [organizations, setOrganizations] = useState<FinanceOrganization[]>([]);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [view, setView] = useState<'calls' | 'organizations'>('calls');
    const load = useCallback(async (pageNo = 1) => {
        setBusy(true);
        setError('');
        try {
            const [callRows, orgRows] = await Promise.all([
                workspaceApi.financeCalls({ ...filters, page: pageNo, per_page: 15 }),
                workspaceApi.financeOrganizations(filters),
            ]);
            setCalls(callRows.data);
            setOrganizations(orgRows.data);
            setPage(callRows.meta?.current_page ?? pageNo);
            setLastPage(callRows.meta?.last_page ?? 1);
        } catch (reason) {
            setError(message(reason));
        } finally {
            setBusy(false);
        }
    }, [filters]);
    useEffect(() => { void load(); }, [load]);
    const updateFilter = (key: string, value: string) => setFilters((current) => ({ ...current, [key]: value }));
    return <>
        <Heading title="Finance" detail="Per-call ledger and organization margin reporting."
            action={<button className={secondaryButton} onClick={() => void workspaceApi.exportFinance(filters).catch((reason) => setError(message(reason)))} type="button">Export CSV</button>} />
        <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-6">
            <input aria-label="Organization UUID filter" className={inputClass} onChange={(event) => updateFilter('organization_id', event.target.value)} placeholder="Organization UUID" value={filters.organization_id} />
            <input aria-label="Agent UUID filter" className={inputClass} onChange={(event) => updateFilter('agent_id', event.target.value)} placeholder="Agent UUID" value={filters.agent_id} />
            <select aria-label="Call status" className={inputClass} onChange={(event) => updateFilter('status', event.target.value)} value={filters.status}><option value="">All statuses</option>{['ended', 'declined', 'unanswered', 'failed', 'cancelled'].map((status) => <option key={status}>{status}</option>)}</select>
            <input aria-label="From date" className={inputClass} onChange={(event) => updateFilter('from', event.target.value)} type="date" value={filters.from} />
            <input aria-label="To date" className={inputClass} onChange={(event) => updateFilter('to', event.target.value)} type="date" value={filters.to} />
            <select aria-label="Profit or loss filter" className={inputClass} onChange={(event) => updateFilter('result', event.target.value)} value={filters.result}><option value="">All results</option><option value="profit">Profit only</option><option value="loss">Loss only</option></select>
        </div>
        <div className="my-4 flex gap-2"><button className={view === 'calls' ? buttonClass : secondaryButton} onClick={() => setView('calls')} type="button">Call ledger</button><button className={view === 'organizations' ? buttonClass : secondaryButton} onClick={() => setView('organizations')} type="button">Organization totals</button></div>
        <ErrorText error={error} />
        {view === 'calls' ? <>
            <DataTable busy={busy} empty={!calls.length} headings={['Call', 'Organization', 'Agent', 'Date', 'Revenue', 'Cost', 'Profit']}>
                <>{calls.map((row) => <tr key={row.entry_id}><td className="p-3">{row.call_id.slice(0, 8)} · {row.status}</td><td className="p-3">{row.organization.name}</td><td className="p-3">{row.agent.name}</td><td className="p-3">{new Date(row.occurred_at).toLocaleDateString()}</td><td className="p-3">{money(row.revenue_minor, row.currency)}</td><td className="p-3">{money(row.cost_minor, row.currency)}</td><td className={`p-3 ${row.profit_minor < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>{money(row.profit_minor, row.currency)}</td></tr>)}</>
            </DataTable>
            <Pager page={page} lastPage={lastPage} setPage={(pageNo) => void load(pageNo)} />
        </> : <DataTable busy={busy} empty={!organizations.length} headings={['Organization', 'Revenue', 'Cost', 'Profit', 'Margin']}>
            <>{organizations.map((row) => <tr key={row.organization_id}><td className="p-3">{row.organization_name}</td><td className="p-3">{money(row.revenue_minor)}</td><td className="p-3">{money(row.cost_minor)}</td><td className="p-3">{money(row.profit_minor)}</td><td className="p-3">{row.margin_percent === null ? '—' : `${row.margin_percent.toFixed(2)}%`}</td></tr>)}</>
        </DataTable>}
    </>;
}

function AuditLogPage() {
    const [entries, setEntries] = useState<AuditLogEntry[]>([]);
    const [action, setAction] = useState('');
    const [entityType, setEntityType] = useState('');
    const [from, setFrom] = useState('');
    const [to, setTo] = useState('');
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const load = useCallback(async (pageNumber = 1) => {
        setBusy(true);
        setError('');
        try {
            const result = await workspaceApi.auditLogs({ action, entity_type: entityType, from, to, page: pageNumber, per_page: 20 });
            setEntries(result.data);
            setPage(result.meta.current_page);
            setLastPage(result.meta.last_page);
        } catch (reason) {
            setError(message(reason));
        } finally {
            setBusy(false);
        }
    }, [action, entityType, from, to]);
    useEffect(() => { void load(); }, [load]);

    return <><Heading title="Audit log" detail="Review administrative changes and the fields that changed." />
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <input aria-label="Audit action filter" className={inputClass} onChange={(event) => setAction(event.target.value)} placeholder="Action (for example agent.updated)" value={action} />
            <input aria-label="Audit entity filter" className={inputClass} onChange={(event) => setEntityType(event.target.value)} placeholder="Entity type" value={entityType} />
            <input aria-label="Audit from date" className={inputClass} onChange={(event) => setFrom(event.target.value)} type="date" value={from} />
            <input aria-label="Audit to date" className={inputClass} onChange={(event) => setTo(event.target.value)} type="date" value={to} />
        </div>
        <ErrorText error={error} />
        <DataTable busy={busy} empty={!entries.length} headings={['Date', 'Action', 'Record', 'User', 'Changes']}>
            <>{entries.map((entry) => <tr key={entry.id}>
                <td className="p-3">{new Date(entry.created_at).toLocaleString()}</td>
                <td className="p-3">{entry.action}</td>
                <td className="p-3">{entry.entity_type.split('\\').at(-1)}<span className="block text-xs text-slate-500">{entry.entity_id ?? '—'}</span></td>
                <td className="p-3">{entry.user?.name ?? 'System'}</td>
                <td className="p-3"><details><summary className="cursor-pointer">View</summary><pre className="mt-2 max-w-md overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-2 text-xs">{JSON.stringify({ old: entry.old_values, new: entry.new_values }, null, 2)}</pre></details></td>
            </tr>)}</>
        </DataTable>
        <Pager page={page} lastPage={lastPage} setPage={(pageNumber) => void load(pageNumber)} />
    </>;
}

function CampaignsPage({ user, notify, organizationId }: SectionProps) {
    const admin = user.account_type === 'staff';
    const canManageOrganizationCampaigns = user.account_type === 'organization'
        && user.organizations?.find((organization) => organization.id === organizationId)?.role !== 'member'
        && user.role !== 'organization_member';
    const [status, setStatus] = useState('');
    const [search, setSearch] = useState('');
    const [campaigns, setCampaigns] = useState<Campaign[]>([]);
    const [selected, setSelected] = useState<CampaignDetail | null>(null);
    const [progress, setProgress] = useState<CampaignProgress | null>(null);
    const [contacts, setContacts] = useState<CampaignContact[]>([]);
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [agents, setAgents] = useState<Agent[]>([]);
    const [phones, setPhones] = useState<Array<{ id: string; phone_e164: string; label: string | null }>>([]);
    const [create, setCreate] = useState(false);
    const [form, setForm] = useState({ name: '', description: '', agent_id: '', outbound_number_id: '' });

    const load = useCallback(async (pageNo = 1) => {
        setBusy(true);
        try {
            const response = await workspaceApi.campaigns(admin, { status, search, page: pageNo, per_page: 15, organization_id: admin ? undefined : organizationId });
            setCampaigns(response.data);
            setPage(response.meta?.current_page ?? pageNo);
            setLastPage(response.meta?.last_page ?? 1);
        } catch (reason) {
            setError(message(reason));
        } finally {
            setBusy(false);
        }
    }, [admin, status, search, organizationId]);
    useEffect(() => { void load(); }, [load]);
    useEffect(() => {
        if (admin) return;
        void Promise.all([workspaceApi.organizationAgents(organizationId), workspaceApi.phoneNumbers(organizationId)])
            .then(([agentRows, phoneRows]) => { setAgents(agentRows.data); setPhones(phoneRows.data); })
            .catch((reason) => setError(message(reason)));
    }, [admin, organizationId]);

    const open = async (item: Campaign) => {
        setBusy(true);
        setError('');
        try {
            const [campaign, counts, rows] = await Promise.all([
                workspaceApi.campaign(item.id, admin),
                workspaceApi.campaignProgress(item.id, admin),
                workspaceApi.campaignContacts(item.id, admin),
            ]);
            setSelected(campaign.data);
            setProgress(counts.data);
            setContacts(rows.data);
        } catch (reason) {
            setError(message(reason));
        } finally {
            setBusy(false);
        }
    };
    useEffect(() => {
        if (!selected || !['queued', 'running', 'paused'].includes(selected.status)) return;
        const timer = window.setInterval(() => {
            void workspaceApi.campaignProgress(selected.id, admin).then((response) => setProgress(response.data)).catch(() => undefined);
        }, 5000);
        return () => window.clearInterval(timer);
    }, [selected, admin]);
    const action = async (campaign: Campaign, verb: 'start' | 'pause' | 'resume' | 'stop') => {
        if (verb === 'stop' && !window.confirm(`Stop campaign ${campaign.name}? Pending contacts will be cancelled.`)) return;
        setBusy(true);
        try {
            await workspaceApi.campaignAction(campaign.id, verb, admin);
            notify(`Campaign ${verb} request completed.`);
            await load();
            if (selected?.id === campaign.id) await open(campaign);
        } catch (reason) {
            setError(message(reason));
        } finally {
            setBusy(false);
        }
    };
    const save = async (event: FormEvent) => {
        event.preventDefault();
        setBusy(true);
        try {
            const response = await workspaceApi.saveCampaign({ ...form, organization_id: organizationId });
            setCreate(false);
            notify('Campaign created. Import a contact file before starting it.');
            await load();
            await open(response.data);
        } catch (reason) {
            setError(message(reason));
        } finally {
            setBusy(false);
        }
    };
    const importFile = async (file?: File) => {
        if (!file || !selected) return;
        setBusy(true);
        try {
            const response = await workspaceApi.importContacts(selected.id, file);
            notify(`Import: ${response.data.accepted_count} accepted, ${response.data.rejected_count} rejected.`);
            await open(selected);
        } catch (reason) {
            setError(message(reason));
        } finally {
            setBusy(false);
        }
    };

    return <>
        <Heading title="Campaigns" detail={admin ? 'History, progress and permitted controls.' : 'Create and manage outbound campaigns.'}
            action={canManageOrganizationCampaigns && <button className={buttonClass} onClick={() => setCreate(true)} type="button">New campaign</button>} />
        {admin && <div className="mb-3 grid gap-2 sm:grid-cols-3"><input aria-label="Search campaigns" className={inputClass} onChange={(event) => setSearch(event.target.value)} placeholder="Search campaigns" value={search} /><select aria-label="Campaign status" className={inputClass} onChange={(event) => setStatus(event.target.value)} value={status}><option value="">All statuses</option>{['draft', 'queued', 'running', 'paused', 'stopped', 'completed', 'failed'].map((item) => <option key={item}>{item}</option>)}</select></div>}
        {create && <form className="mb-4 grid gap-2 rounded-xl bg-slate-50 p-4 sm:grid-cols-2" onSubmit={(event) => void save(event)}><h3 className="font-semibold sm:col-span-2">Create campaign</h3>
            <label className="text-sm">Name<input className={`${inputClass} mt-1`} onChange={(event) => setForm({ ...form, name: event.target.value })} required value={form.name} /></label>
            <label className="text-sm">Description<input className={`${inputClass} mt-1`} onChange={(event) => setForm({ ...form, description: event.target.value })} value={form.description} /></label>
            <label className="text-sm">Agent<select className={`${inputClass} mt-1`} onChange={(event) => setForm({ ...form, agent_id: event.target.value })} required value={form.agent_id}><option value="">Choose agent</option>{agents.filter((agent) => ['outbound', 'both'].includes(agent.call_direction) && agent.status === 'active').map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label>
            <label className="text-sm">Outbound number<select className={`${inputClass} mt-1`} onChange={(event) => setForm({ ...form, outbound_number_id: event.target.value })} required value={form.outbound_number_id}><option value="">Choose number</option>{phones.map((phone) => <option key={phone.id} value={phone.id}>{phone.label ? `${phone.label} · ` : ''}{phone.phone_e164}</option>)}</select></label>
            <div className="flex gap-2 sm:col-span-2"><button className={buttonClass} disabled={busy}>Create</button><button className={secondaryButton} onClick={() => setCreate(false)} type="button">Cancel</button></div>
        </form>}
        <ErrorText error={error} />
        <DataTable busy={busy} empty={!campaigns.length} headings={['Campaign', 'Organization', 'Status', 'Contacts', 'Actions']}>
            <>{campaigns.map((campaign) => <tr key={campaign.id}><td className="p-3">{campaign.name}</td><td className="p-3">{campaign.organization?.name ?? 'My organization'}</td><td className="p-3">{campaign.status}</td><td className="p-3">{campaign.contact_count}</td><td className="p-3"><div className="flex flex-wrap gap-1"><button className={secondaryButton} onClick={() => void open(campaign)} type="button">Details</button>{(admin || canManageOrganizationCampaigns ? campaignActions(campaign) : []).map((verb) => <button className={secondaryButton} disabled={busy} key={verb} onClick={() => void action(campaign, verb)} type="button">{verb}</button>)}</div></td></tr>)}</>
        </DataTable>
        <Pager page={page} lastPage={lastPage} setPage={(pageNo) => void load(pageNo)} />
        {selected && <section className="mt-6 rounded-xl border border-slate-200 p-4"><div className="flex flex-wrap justify-between gap-2"><div><h3 className="text-lg font-semibold">{selected.name}</h3><p className="text-sm text-slate-500">{selected.status} · {selected.contact_count} contacts · {selected.outbound_number}</p></div><div className="flex flex-wrap gap-2">{(admin || canManageOrganizationCampaigns ? campaignActions(selected) : []).map((verb) => <button className={secondaryButton} key={verb} onClick={() => void action(selected, verb)} type="button">{verb}</button>)}<button className={secondaryButton} onClick={() => void workspaceApi.exportCampaign(selected.id, admin).catch((reason) => setError(message(reason)))} type="button">Download report</button><button className={secondaryButton} onClick={() => setSelected(null)} type="button">Close</button></div></div>
            {progress && <div className="my-3 flex flex-wrap gap-3 text-sm">{Object.entries(progress.by_status).map(([key, value]) => <span className="rounded bg-slate-100 px-2 py-1" key={key}>{key}: {value}</span>)}</div>}
            {canManageOrganizationCampaigns && selected.status === 'draft' && <label className="my-2 inline-block cursor-pointer rounded border border-slate-300 px-3 py-2 text-sm">Import contacts<input accept=".csv,.txt,.xlsx" className="hidden" onChange={(event) => void importFile(event.target.files?.[0])} type="file" /></label>}
            <DataTable busy={false} empty={!contacts.length} headings={['Phone', 'Name', 'Status', 'Attempts', 'Duration', 'Failure reason']}><>{contacts.map((contact) => <tr key={contact.id}><td className="p-3">{contact.phone_e164}</td><td className="p-3">{contact.name ?? '—'}</td><td className="p-3">{contact.status}</td><td className="p-3">{contact.attempts}</td><td className="p-3">{contact.duration_seconds}s</td><td className="p-3">{contact.last_failure_reason ?? '—'}</td></tr>)}</></DataTable>
            {selected.import_summary?.rejected_rows?.length ? <details className="mt-2 text-sm"><summary>Rejected import rows ({selected.import_summary.rejected_rows.length})</summary><ul className="mt-2 list-inside list-disc">{selected.import_summary.rejected_rows.map((row) => <li key={`${row.row}-${row.phone}`}>Row {row.row}: {row.phone ?? '(empty)'} — {row.reason}</li>)}</ul></details> : null}
        </section>}
    </>;
}

function WalletPage({ notify, organizationId }: SectionProps) {
    const [wallet,setWallet]=useState<Wallet|null>(null); const [transactions,setTransactions]=useState<WalletTransaction[]>([]); const [packages,setPackages]=useState<Package[]>([]); const [payments,setPayments]=useState<Payment[]>([]); const [error,setError]=useState(''); const [busy,setBusy]=useState(false); const [transactionPage,setTransactionPage]=useState(1); const [transactionLastPage,setTransactionLastPage]=useState(1);
    const load=useCallback(async(page=transactionPage)=>{setBusy(true);try{const [w,t,p,h]=await Promise.all([workspaceApi.wallet(organizationId),workspaceApi.walletTransactions(page,organizationId),workspaceApi.packages(),workspaceApi.payments(false,1,organizationId)]);setWallet(w.data);setTransactions(t.data);setTransactionPage(t.meta?.current_page??page);setTransactionLastPage(t.meta?.last_page??1);setPackages(p.data);setPayments(h.data);}catch(e){setError(message(e));}finally{setBusy(false);}},[transactionPage,organizationId]);useEffect(()=>{void load();},[load]);
    const checkout=async(item:Package)=>{setBusy(true);try{const idempotencyKey=crypto.randomUUID();const result=await workspaceApi.checkout(item.id,idempotencyKey,organizationId);notify('Checkout session created. Redirecting to Stripe test checkout.');window.location.assign(result.data.checkout_url);}catch(e){setError(message(e));setBusy(false);}};
    return <><Heading title="Wallet & packages" detail="Buy credits and review organization balances."/><ErrorText error={error}/><div className="mb-5 grid gap-3 sm:grid-cols-3">{[['Available credits',wallet?.balance_credits??'—'],['Purchased',wallet?.credits_purchased??'—'],['Used',wallet?.credits_used??'—']].map(([label,value])=><article className="rounded-xl border p-4" key={label}><p className="text-sm text-slate-500">{label}</p><strong className="mt-1 block text-2xl">{value}</strong></article>)}</div><h3 className="mb-2 font-semibold">Available packages</h3><div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{packages.map(item=><article className="rounded-xl border p-4" key={item.id}><h4 className="font-semibold">{item.name}</h4><p className="text-sm text-slate-500">{item.description}</p><p className="my-2 text-lg font-semibold">{money(item.price_minor,item.currency)} · {item.credits} credits</p><button className={buttonClass} disabled={busy} onClick={()=>void checkout(item)}>Buy package</button></article>)}</div><h3 className="mb-2 mt-6 font-semibold">Wallet transactions</h3><DataTable busy={busy} empty={!transactions.length} headings={['Type','Credit change','Balance after','Date']}><>{transactions.map(tx=><tr key={tx.id}><td className="p-3">{tx.type}</td><td className="p-3">{tx.credits_delta}</td><td className="p-3">{tx.balance_after}</td><td className="p-3">{new Date(tx.created_at).toLocaleString()}</td></tr>)}</></DataTable><Pager page={transactionPage} lastPage={transactionLastPage} setPage={(next)=>void load(next)}/><h3 className="mb-2 mt-6 font-semibold">Payment history</h3><DataTable busy={busy} empty={!payments.length} headings={['Package','Amount','Status','Date']}><>{payments.map(p=><tr key={p.id}><td className="p-3">{p.package_name}</td><td className="p-3">{money(p.amount_minor,p.currency)}</td><td className="p-3">{p.status}</td><td className="p-3">{new Date(p.created_at).toLocaleDateString()}</td></tr>)}</></DataTable></>;
}

function campaignActions(campaign: Campaign): Array<'start'|'pause'|'resume'|'stop'> { if (campaign.status==='draft') return ['start']; if (campaign.status==='queued'||campaign.status==='running') return ['pause','stop']; if (campaign.status==='paused') return ['resume','stop']; return []; }
