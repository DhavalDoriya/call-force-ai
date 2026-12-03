import * as React from 'react';
import * as Common from '../../workspace/components';
import type { Organization, PaginatedResponse } from '../../types';
import { organizationApi } from './api';
import type { OrganizationInvitation, OrganizationMember, OrganizationSummary } from '../../types/business';
import type { SectionProps } from '../../workspace/types';
import { useRequestSequence } from '../../shared/useRequestSequence';

export function OrganizationsPage({ user, notify }: SectionProps) {
    const canManage = user.role === 'super_admin' || user.role === 'support';
    const [search, setSearch] = React.useState('');
    const [status, setStatus] = React.useState('');
    const [from, setFrom] = React.useState('');
    const [to, setTo] = React.useState('');
    const [sms, setSms] = React.useState('');
    const [transfer, setTransfer] = React.useState('');
    const [memory, setMemory] = React.useState('');
    const [page, setPage] = React.useState(1);
    const [perPage, setPerPage] = React.useState(10);
    const [sortBy, setSortBy] = React.useState('created_at');
    const [sortDirection, setSortDirection] = React.useState<'asc' | 'desc'>('desc');
    const [selected, setSelected] = React.useState<string[]>([]);
    const [pendingBulk, setPendingBulk] = React.useState<'activate' | 'deactivate' | 'delete' | null>(null);
    const [editing, setEditing] = React.useState<Organization | null>(null);
    const [detail, setDetail] = React.useState<OrganizationSummary | null>(null);
    const [detailOpen, setDetailOpen] = React.useState(false);
    const [detailBusy, setDetailBusy] = React.useState(false);
    const [members, setMembers] = React.useState<OrganizationMember[]>([]);
    const [invitations, setInvitations] = React.useState<OrganizationInvitation[]>([]);
    const [inviteEmail, setInviteEmail] = React.useState('');
    const [inviteRole, setInviteRole] = React.useState<'admin' | 'member'>('admin');
    const [acceptUrl, setAcceptUrl] = React.useState('');
    const [form, setForm] = React.useState<Record<string, string | boolean>>({ code: '', slug: '', name: '', email: '', phone: '', currency: 'INR', max_concurrent_calls: '3', status: 'active', sms_enabled: false, call_transfer_enabled: false, caller_memory_enabled: false });
    const [formOpen, setFormOpen] = React.useState(false);
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState('');
    const [result, setResult] = React.useState<PaginatedResponse<Organization> | null>(null);
    const listRequests = useRequestSequence();
    const detailRequests = useRequestSequence();

    const filters = { search, status, created_from: from, created_to: to, sms_enabled: sms, call_transfer_enabled: transfer, caller_memory_enabled: memory, sort_by: sortBy, sort_dir: sortDirection };
    const load = React.useCallback(async (pageNumber = 1, pageSize = perPage) => {
        const requestId = listRequests.begin();
        setBusy(true);
        setError('');
        try {
            const response = await organizationApi.list({ ...filters, page: pageNumber, per_page: pageSize });
            if (!listRequests.isCurrent(requestId)) return;
            setResult(response);
            setPage(response.meta?.current_page ?? pageNumber);
            setSelected([]);
        } catch (reason) { if (listRequests.isCurrent(requestId)) setError(Common.message(reason)); }
        finally { if (listRequests.isCurrent(requestId)) setBusy(false); }
    }, [search, status, from, to, sms, transfer, memory, perPage, sortBy, sortDirection, listRequests]);
    React.useEffect(() => { void load(1); }, [search, status, from, to, sms, transfer, memory, perPage, sortBy, sortDirection]);
    const startEdit = (item?: Organization) => {
        setEditing(item ?? null);
        setForm(item ? { code: item.code, slug: item.slug, name: item.name, email: item.email, phone: item.phone, currency: item.currency, max_concurrent_calls: String(item.max_concurrent_calls), status: item.status, sms_enabled: item.features.sms_enabled, call_transfer_enabled: item.features.call_transfer_enabled, caller_memory_enabled: item.features.caller_memory_enabled } : { code: '', slug: '', name: '', email: '', phone: '', currency: 'INR', max_concurrent_calls: '3', status: 'active', sms_enabled: false, call_transfer_enabled: false, caller_memory_enabled: false });
        setFormOpen(true);
    };
    const save = async () => {
        setBusy(true);
        try {
            await organizationApi.save({ ...form, max_concurrent_calls: Number(form.max_concurrent_calls) }, editing?.id);
            notify(editing ? 'Organization updated.' : 'Organization created.');
            setFormOpen(false);
            await load();
        } catch (reason) { notify(Common.message(reason), true); }
        finally { setBusy(false); }
    };
    const bulk = async (action: 'activate' | 'deactivate' | 'delete') => {
        setBusy(true);
        try {
            const response = await organizationApi.bulkAction(action, selected);
            const successfulCount = response.data.filter((item) => item.success).length;
            notify(`${successfulCount} of ${selected.length} organizations processed.`, successfulCount < selected.length);
            setSelected([]);
            setPendingBulk(null);
            await load();
        } catch (reason) { notify(Common.message(reason), true); }
        finally { setBusy(false); }
    };
    const openDetails = async (organization: Organization) => {
        const requestId = detailRequests.begin();
        setDetailOpen(true);
        setDetail(null);
        setDetailBusy(true);
        setAcceptUrl('');
        try {
            const [summary, access] = await Promise.all([organizationApi.summary(organization.id), organizationApi.users(organization.id)]);
            if (!detailRequests.isCurrent(requestId)) return;
            setDetail(summary.data);
            setMembers(access.data.members);
            setInvitations(access.data.invitations);
        } catch (reason) { if (detailRequests.isCurrent(requestId)) setError(Common.message(reason)); }
        finally { if (detailRequests.isCurrent(requestId)) setDetailBusy(false); }
    };
    const refreshAccess = async () => {
        if (!detail) return;
        const access = await organizationApi.users(detail.organization.id);
        setMembers(access.data.members);
        setInvitations(access.data.invitations);
    };
    const sort = (column: string) => { setSortDirection(sortBy === column && sortDirection === 'asc' ? 'desc' : 'asc'); setSortBy(column); };
    const toggleSelected = (id: string, checked: boolean) => setSelected((current) => checked ? [...new Set([...current, id])] : current.filter((selectedId) => selectedId !== id));
    const allSelected = Boolean(result?.data.length) && result?.data.every((organization) => selected.includes(organization.id));

    return <>
<Common.Heading action={<div className="flex gap-2"><Common.ExportDialogButton disabled={busy} filters={[["Search", search], ["Status", status], ["Created", from || to ? `${from || 'Any'} – ${to || 'Any'}` : ''], ["SMS", sms === '1' ? 'Enabled' : sms === '0' ? 'Disabled' : ''], ["Call transfer", transfer === '1' ? 'Enabled' : transfer === '0' ? 'Disabled' : ''], ["Caller memory", memory === '1' ? 'Enabled' : memory === '0' ? 'Disabled' : '']]} onDownload={() => organizationApi.export(filters)} recordCount={result?.meta?.total} scope="Organization records" title="Export organizations"/>{canManage && <button className={Common.buttonClass} onClick={() => startEdit()} type="button"><Common.Icon name="plus" size={16}/>Add organization</button>}</div>} detail="Search, filter, manage and export organization accounts." icon="organizations" title="Organizations"/>
        <div className="cf-filter-row">
            <label className="cf-filter-field"><span>Search</span><input aria-label="Search organizations" className={Common.inputClass} onChange={(event) => setSearch(event.target.value)} placeholder="Name, email, or code" value={search}/></label>
            <label className="cf-filter-field"><span>Status</span><Common.Select aria-label="Status filter" className={Common.inputClass} onValueChange={(value) => setStatus(value)} value={status}><option value="">All statuses</option><option>active</option><option>inactive</option><option>suspended</option></Common.Select></label>
            <Common.DateRangeFilter from={from} label="Created date" onChange={(start, end) => { setFrom(start); setTo(end); }} to={to}/>
            {[{ label: 'SMS', value: sms, update: setSms }, { label: 'Call transfer', value: transfer, update: setTransfer }, { label: 'Caller memory', value: memory, update: setMemory }].map((filter) => <label className="cf-filter-field" key={filter.label}><span>{filter.label}</span><Common.Select aria-label={`${filter.label} filter`} className={Common.inputClass} onValueChange={(value) => filter.update(value)} value={filter.value}><option value="">Any</option><option value="1">Enabled</option><option value="0">Disabled</option></Common.Select></label>)}
        </div>
        <Common.ErrorText error={error}/>
        {canManage && selected.length > 0 && <div aria-label="Bulk organization actions" className="cf-bulk-actions">
            <span className="cf-bulk-actions__count"><Common.Icon name="check" size={14}/>{selected.length} selected</span>
            <div className="cf-bulk-actions__buttons">
                <button className="cf-bulk-action cf-bulk-action--activate" onClick={() => setPendingBulk('activate')} type="button"><Common.Icon name="check" size={16}/>Activate</button>
                <button className="cf-bulk-action cf-bulk-action--deactivate" onClick={() => setPendingBulk('deactivate')} type="button"><Common.Icon name="pause" size={16}/>Deactivate</button>
                <button className="cf-bulk-action cf-bulk-action--delete" onClick={() => setPendingBulk('delete')} type="button"><Common.Icon name="delete" size={16}/>Soft delete</button>
            </div>
        </div>}
        <div className="cf-table-wrap"><table className="cf-table text-sm"><thead><tr><th><input aria-label="Select all organizations on this page" checked={allSelected} onChange={(event) => setSelected(event.target.checked ? result?.data.map((organization) => organization.id) ?? [] : [])} type="checkbox"/></th><th><Common.SortButton column="name" label="Organization" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/></th><th>Code</th><th>Email</th><th><Common.SortButton column="agents_count" label="Agents" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/></th><th><Common.SortButton column="status" label="Status" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/></th><th>Actions</th></tr></thead><tbody>{result?.data.map((organization) => <tr key={organization.id}><td><input aria-label={`Select ${organization.name}`} checked={selected.includes(organization.id)} onChange={(event) => toggleSelected(organization.id, event.target.checked)} type="checkbox"/></td><td className="font-medium">{organization.name}</td><td>{organization.code}</td><td>{organization.email}</td><td>{organization.agents_count ?? '—'}</td><td>{canManage ? <Common.StatusToggle active={organization.status === 'active'} disabled={busy} label={organization.name} onConfirm={() => void organizationApi.setStatus(organization.id, organization.status === 'active' ? 'deactivate' : 'activate').then(() => { notify(`Organization ${organization.status === 'active' ? 'deactivated' : 'activated'}.`); return load(); }).catch((reason) => notify(Common.message(reason), true))}/> : <Common.StatusBadge value={organization.status}/>}</td><td><button aria-label={`View ${organization.name}`} className="cf-icon-action" onClick={() => void openDetails(organization)} title="View organization" type="button"><Common.Icon name="view" size={16}/></button>{canManage && <button aria-label={`Edit ${organization.name}`} className="cf-icon-action" onClick={() => startEdit(organization)} title="Edit organization" type="button"><Common.Icon name="edit" size={16}/></button>}</td></tr>)}</tbody></table><Common.Loading busy={busy} empty={!busy && (result?.data.length ?? 0) === 0}/></div>
        {result && <Common.Pager page={page} lastPage={result.meta?.last_page ?? 1} perPage={perPage} setPage={(nextPage) => void load(nextPage)} setPerPage={(size) => { setPerPage(size); setPage(1); }}/>}
        <Common.AccessibleDialog description={editing ? 'Update organization details and feature settings.' : 'Create an organization account.'} onClose={() => setFormOpen(false)} open={formOpen} title={editing ? 'Edit organization' : 'Add organization'}>
            <Common.ConfirmingForm busy={busy} description={`${editing ? 'Save changes to' : 'Create'} ${String(form.name || 'this organization')}?`} onConfirm={() => void save()} title={editing ? 'Confirm organization changes' : 'Confirm new organization'}>
                <div className="cf-organization-form-grid">{[['code', 'Code'], ['slug', 'Slug'], ['name', 'Name'], ['email', 'Email'], ['phone', 'Phone'], ['currency', 'Currency'], ['max_concurrent_calls', 'Call concurrency']].map(([key, label]) => <label className="cf-organization-field" key={key}>{label}<input autoComplete="off" className={Common.inputClass} onChange={(event) => setForm({ ...form, [key]: event.target.value })} required value={String(form[key] ?? '')}/></label>)}<label className="cf-organization-field">Status<Common.Select className={Common.inputClass} onValueChange={(value) => setForm({ ...form, status: value })} value={String(form.status)}><option>active</option><option>inactive</option><option>suspended</option></Common.Select></label></div>
                <fieldset className="cf-feature-settings"><legend>Organization features</legend><div className="cf-feature-settings__grid">{(['sms_enabled', 'call_transfer_enabled', 'caller_memory_enabled'] as const).map((key) => <Common.ToggleSwitch checked={Boolean(form[key])} key={key} label={key.replaceAll('_', ' ')} onChange={(checked) => setForm({ ...form, [key]: checked })}/>)}</div></fieldset>
                <div className="cf-dialog__actions"><button className={Common.secondaryButton} onClick={() => setFormOpen(false)} type="button">Cancel</button><button className={Common.buttonClass} disabled={busy} type="submit">Review changes</button></div>
            </Common.ConfirmingForm>
        </Common.AccessibleDialog>
        <Common.ConfirmationDialog busy={busy} confirmLabel={pendingBulk ?? 'Confirm'} danger={pendingBulk === 'delete'} description={`${pendingBulk === 'delete' ? 'Soft-delete' : pendingBulk} ${selected.length} selected organizations? This action affects the selected records.`} onCancel={() => setPendingBulk(null)} onConfirm={() => { if (pendingBulk) void bulk(pendingBulk); }} open={pendingBulk !== null} title="Confirm bulk action"/>
        <Common.AccessibleDialog className="cf-dialog--organization" description="Organization details, wallet summary, and access management." onClose={() => setDetailOpen(false)} open={detailOpen} title={detail?.organization.name ?? 'Organization details'}>
            {detailBusy ? <Common.Loading busy empty={false}/> : detail ? <div className="cf-organization-detail">
                <div className="cf-organization-detail__summary">
                    <div><strong>Email and status</strong><span>{detail.organization.email} · <Common.StatusBadge value={detail.organization.status}/></span></div>
                    <div><strong>Assigned agents ({detail.agents.length})</strong><span>{detail.agents.map((agent) => agent.name).join(', ') || 'No agents assigned'}</span></div>
                    <div><strong>Wallet balance</strong><span>{detail.wallet ? `${detail.wallet.balance_credits} credits · ${detail.wallet.transactions.length} recent transactions` : 'Wallet details unavailable'}</span></div>
                </div>
                <section className="cf-organization-detail__section">
                    <h3>Organization access <span className="text-xs font-normal text-slate-500">({members.length})</span></h3>
                    <Common.DataTable busy={false} empty={!members.length} headings={['Name', 'Email', 'Role', 'Access', 'Action']}><>{members.map((member) => <tr key={member.id}><td>{member.name}</td><td>{member.email}</td><td>{member.role}</td><td>{member.membership_status}</td><td>{user.role === 'super_admin' && <Common.ConfirmActionButton ariaLabel={`Revoke ${member.email}`} danger description={`Remove ${member.email} from this organization?`} icon="delete" onConfirm={() => void organizationApi.removeMember(detail.organization.id, member.id).then(() => { notify('Organization access revoked.'); return refreshAccess(); }).catch((reason) => notify(Common.message(reason), true))} title="Revoke organization access"/>}</td></tr>)}</></Common.DataTable>
                </section>
                {user.role === 'super_admin' && <>
                    <section className="cf-organization-detail__section">
                        <h3>Invite organization admin or member</h3>
                        <Common.ConfirmingForm className="cf-organization-detail__invite-form" description={`Invite ${inviteEmail} as an organization ${inviteRole}?`} onConfirm={() => void organizationApi.invite(detail.organization.id, inviteEmail, inviteRole).then((response) => { setAcceptUrl(response.data.accept_url); setInviteEmail(''); notify('Invitation created. Copy the acceptance link.'); return refreshAccess(); }).catch((reason) => notify(Common.message(reason), true))} title="Confirm invitation">
                            <label>Email<input aria-label="Invite email" autoComplete="off" className={Common.inputClass} onChange={(event) => setInviteEmail(event.target.value)} required type="email" value={inviteEmail}/></label>
                            <label>Role<Common.Select aria-label="Invitation role" className={Common.inputClass} onValueChange={(value) => setInviteRole(value as 'admin' | 'member')} value={inviteRole}><option value="admin">Admin</option><option value="member">Member</option></Common.Select></label>
                            <div className="cf-dialog__actions"><button className={Common.buttonClass} type="submit">Review invitation</button></div>
                        </Common.ConfirmingForm>
                        {acceptUrl && <p className="cf-organization-detail__link break-all text-sm">Invitation link: <a className="text-indigo-700 underline" href={acceptUrl}>{acceptUrl}</a></p>}
                    </section>
                    <section className="cf-organization-detail__section">
                        <h3>Pending invitations <span className="text-xs font-normal text-slate-500">({invitations.length})</span></h3>
                        <Common.DataTable busy={false} empty={!invitations.length} headings={['Email', 'Role', 'Expires', 'Actions']}><>{invitations.map((invitation) => <tr key={invitation.id}><td>{invitation.email}</td><td>{invitation.role}</td><td>{new Date(invitation.expires_at).toLocaleString()}</td><td><Common.ConfirmActionButton ariaLabel={`Reissue invitation to ${invitation.email}`} description={`Reissue the invitation to ${invitation.email}?`} icon="edit" onConfirm={() => void organizationApi.reissueInvitation(detail.organization.id, invitation.id).then((response) => { setAcceptUrl(response.data.accept_url); notify('Invitation reissued.'); return refreshAccess(); }).catch((reason) => notify(Common.message(reason), true))} title="Reissue invitation"/><Common.ConfirmActionButton ariaLabel={`Revoke invitation to ${invitation.email}`} danger description={`Revoke the pending invitation to ${invitation.email}?`} icon="delete" onConfirm={() => void organizationApi.revokeInvitation(detail.organization.id, invitation.id).then(() => { notify('Invitation revoked.'); return refreshAccess(); }).catch((reason) => notify(Common.message(reason), true))} title="Revoke invitation"/></td></tr>)}</></Common.DataTable>
                    </section>
                </>}
            </div> : <p className="cf-empty-state">Organization details are unavailable.</p>}
        </Common.AccessibleDialog>
    </>;
}

