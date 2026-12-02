import * as React from 'react';
import * as Common from './components';
import type { Agent, Organization, PaginatedResponse } from '../types';
import { workspaceApi, type OrganizationMember, type OrganizationInvitation, type OrganizationSummary } from '../lib/workspace';
import type { SectionProps } from './types';

async function loadOrganizationOptions(search: string): Promise<Common.SearchableOption[]> {
    const response = await workspaceApi.organizations({ search, per_page: 100, sort_by: 'name', sort_dir: 'asc' });
    return response.data.map((organization) => ({ value: organization.id, label: organization.name }));
}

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

    const filters = { search, status, created_from: from, created_to: to, sms_enabled: sms, call_transfer_enabled: transfer, caller_memory_enabled: memory, sort_by: sortBy, sort_dir: sortDirection };
    const load = React.useCallback(async (pageNumber = 1, pageSize = perPage) => {
        setBusy(true);
        setError('');
        try {
            const response = await workspaceApi.organizations({ ...filters, page: pageNumber, per_page: pageSize });
            setResult(response);
            setPage(response.meta?.current_page ?? pageNumber);
            setSelected([]);
        } catch (reason) { setError(Common.message(reason)); }
        finally { setBusy(false); }
    }, [search, status, from, to, sms, transfer, memory, perPage, sortBy, sortDirection]);
    React.useEffect(() => { void load(1); }, [search, status, from, to, sms, transfer, memory, perPage, sortBy, sortDirection]);
    const startEdit = (item?: Organization) => {
        setEditing(item ?? null);
        setForm(item ? { code: item.code, slug: item.slug, name: item.name, email: item.email, phone: item.phone, currency: item.currency, max_concurrent_calls: String(item.max_concurrent_calls), status: item.status, sms_enabled: item.features.sms_enabled, call_transfer_enabled: item.features.call_transfer_enabled, caller_memory_enabled: item.features.caller_memory_enabled } : { code: '', slug: '', name: '', email: '', phone: '', currency: 'INR', max_concurrent_calls: '3', status: 'active', sms_enabled: false, call_transfer_enabled: false, caller_memory_enabled: false });
        setFormOpen(true);
    };
    const save = async () => {
        setBusy(true);
        try {
            await workspaceApi.saveOrganization({ ...form, max_concurrent_calls: Number(form.max_concurrent_calls) }, editing?.id);
            notify(editing ? 'Organization updated.' : 'Organization created.');
            setFormOpen(false);
            await load();
        } catch (reason) { setError(Common.message(reason)); }
        finally { setBusy(false); }
    };
    const bulk = async (action: 'activate' | 'deactivate' | 'delete') => {
        setBusy(true);
        try {
            const response = await workspaceApi.bulkOrganizations(action, selected);
            notify(`${response.data.filter((item) => item.success).length} of ${selected.length} organizations processed.`);
            setSelected([]);
            setPendingBulk(null);
            await load();
        } catch (reason) { setError(Common.message(reason)); }
        finally { setBusy(false); }
    };
    const openDetails = async (organization: Organization) => {
        setDetailOpen(true);
        setDetail(null);
        setDetailBusy(true);
        setAcceptUrl('');
        try {
            const [summary, access] = await Promise.all([workspaceApi.organizationSummary(organization.id), workspaceApi.organizationUsers(organization.id)]);
            setDetail(summary.data);
            setMembers(access.data.members);
            setInvitations(access.data.invitations);
        } catch (reason) { setError(Common.message(reason)); }
        finally { setDetailBusy(false); }
    };
    const refreshAccess = async () => {
        if (!detail) return;
        const access = await workspaceApi.organizationUsers(detail.organization.id);
        setMembers(access.data.members);
        setInvitations(access.data.invitations);
    };
    const sort = (column: string) => { setSortDirection(sortBy === column && sortDirection === 'asc' ? 'desc' : 'asc'); setSortBy(column); };
    const toggleSelected = (id: string, checked: boolean) => setSelected((current) => checked ? [...new Set([...current, id])] : current.filter((selectedId) => selectedId !== id));
    const allSelected = Boolean(result?.data.length) && result?.data.every((organization) => selected.includes(organization.id));

    return <>
        <Common.Heading action={<div className="flex gap-2"><Common.ExportDialogButton disabled={busy} filters={[["Search", search], ["Status", status], ["Created", from || to ? `${from || 'Any'} – ${to || 'Any'}` : ''], ["SMS", sms], ["Call transfer", transfer], ["Caller memory", memory]]} onDownload={() => void workspaceApi.exportOrganizations(filters).catch((reason) => setError(Common.message(reason)))} recordCount={result?.meta?.total} scope="Organization records" title="Export organizations"/>{canManage && <button className={Common.buttonClass} onClick={() => startEdit()} type="button"><Common.Icon name="plus" size={16}/>Add organization</button>}</div>} detail="Search, filter, manage and export organization accounts." title="Organizations"/>
        <div className="cf-filter-row"><input aria-label="Search organizations" className={Common.inputClass} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email, or code…" value={search}/><Common.Select aria-label="Status filter" className={Common.inputClass} onValueChange={(value) => setStatus(value)} value={status}><option value="">All statuses</option><option>active</option><option>inactive</option><option>suspended</option></Common.Select><Common.DateRangeFilter from={from} label="Created date" onChange={(start, end) => { setFrom(start); setTo(end); }} to={to}/>{[{ label: 'SMS', value: sms, update: setSms }, { label: 'Call transfer', value: transfer, update: setTransfer }, { label: 'Caller memory', value: memory, update: setMemory }].map((filter) => <Common.Select aria-label={`${filter.label} filter`} className={Common.inputClass} key={filter.label} onValueChange={(value) => filter.update(value)} value={filter.value}><option value="">{filter.label}: any</option><option value="true">Enabled</option><option value="false">Disabled</option></Common.Select>)}</div>
        <Common.ErrorText error={error}/>
        {canManage && selected.length > 0 && <div className="my-3 flex flex-wrap items-center gap-2 text-sm"><span>{selected.length} selected</span>{(['activate', 'deactivate', 'delete'] as const).map((action) => <button className={action === 'delete' ? 'cf-button cf-dialog__danger' : Common.secondaryButton} key={action} onClick={() => setPendingBulk(action)} type="button">{action === 'delete' ? 'Soft delete' : action}</button>)}</div>}
        <div className="cf-table-wrap"><table className="cf-table text-sm"><thead><tr><th><input aria-label="Select all organizations on this page" checked={allSelected} onChange={(event) => setSelected(event.target.checked ? result?.data.map((organization) => organization.id) ?? [] : [])} type="checkbox"/></th><th><Common.SortButton column="name" label="Organization" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/></th><th>Code</th><th>Email</th><th><Common.SortButton column="agents_count" label="Agents" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/></th><th><Common.SortButton column="status" label="Status" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/></th><th>Actions</th></tr></thead><tbody>{result?.data.map((organization) => <tr key={organization.id}><td><input aria-label={`Select ${organization.name}`} checked={selected.includes(organization.id)} onChange={(event) => toggleSelected(organization.id, event.target.checked)} type="checkbox"/></td><td className="font-medium">{organization.name}</td><td>{organization.code}</td><td>{organization.email}</td><td>{organization.agents_count ?? '—'}</td><td><Common.StatusBadge value={organization.status}/></td><td><button aria-label={`View ${organization.name}`} className="cf-icon-action" onClick={() => void openDetails(organization)} title="View organization" type="button"><Common.Icon name="view" size={16}/></button>{canManage && <><button aria-label={`Edit ${organization.name}`} className="cf-icon-action" onClick={() => startEdit(organization)} title="Edit organization" type="button"><Common.Icon name="edit" size={16}/></button><Common.StatusToggle active={organization.status === 'active'} label={organization.name} onConfirm={() => void workspaceApi.organizationAction(organization.id, organization.status === 'active' ? 'deactivate' : 'activate').then(() => load()).catch((reason) => setError(Common.message(reason)))}/></>}</td></tr>)}</tbody></table><Common.Loading busy={busy} empty={!busy && (result?.data.length ?? 0) === 0}/></div>
        {result && <Common.Pager page={page} lastPage={result.meta?.last_page ?? 1} perPage={perPage} setPage={(nextPage) => void load(nextPage)} setPerPage={(size) => { setPerPage(size); setPage(1); }}/>}
        <Common.AccessibleDialog description={editing ? 'Update organization details and feature settings.' : 'Create an organization account.'} onClose={() => setFormOpen(false)} open={formOpen} title={editing ? 'Edit organization' : 'Add organization'}>
            <Common.ConfirmingForm busy={busy} description={`${editing ? 'Save changes to' : 'Create'} ${String(form.name || 'this organization')}?`} onConfirm={() => void save()} title={editing ? 'Confirm organization changes' : 'Confirm new organization'}>
                <div className="cf-organization-form-grid">{[['code', 'Code'], ['slug', 'Slug'], ['name', 'Name'], ['email', 'Email'], ['phone', 'Phone'], ['currency', 'Currency'], ['max_concurrent_calls', 'Call concurrency']].map(([key, label]) => <label className="cf-organization-field" key={key}>{label}<input autoComplete="off" className={Common.inputClass} onChange={(event) => setForm({ ...form, [key]: event.target.value })} required value={String(form[key] ?? '')}/></label>)}<label className="cf-organization-field">Status<Common.Select className={Common.inputClass} onValueChange={(value) => setForm({ ...form, status: value })} value={String(form.status)}><option>active</option><option>inactive</option><option>suspended</option></Common.Select></label></div>
                <fieldset className="cf-feature-settings"><legend>Organization features</legend><div className="cf-feature-settings__grid">{(['sms_enabled', 'call_transfer_enabled', 'caller_memory_enabled'] as const).map((key) => <Common.ToggleSwitch checked={Boolean(form[key])} key={key} label={key.replaceAll('_', ' ')} onChange={(checked) => setForm({ ...form, [key]: checked })}/>)}</div></fieldset>
                <div className="cf-dialog__actions"><button className={Common.secondaryButton} onClick={() => setFormOpen(false)} type="button">Cancel</button><button className={Common.buttonClass} disabled={busy} type="submit">Review changes</button></div>
            </Common.ConfirmingForm>
        </Common.AccessibleDialog>
        <Common.ConfirmationDialog busy={busy} confirmLabel={pendingBulk ?? 'Confirm'} danger={pendingBulk === 'delete'} description={`${pendingBulk === 'delete' ? 'Soft-delete' : pendingBulk} ${selected.length} selected organizations? This action affects the selected records.`} onCancel={() => setPendingBulk(null)} onConfirm={() => { if (pendingBulk) void bulk(pendingBulk); }} open={pendingBulk !== null} title="Confirm bulk action"/>
        <Common.AccessibleDialog className="cf-campaign-detail" description="Organization details, wallet summary, and access management." onClose={() => setDetailOpen(false)} open={detailOpen} title={detail?.organization.name ?? 'Organization details'}>
            {detailBusy ? <Common.Loading busy empty={false}/> : detail ? <><p className="text-sm">{detail.organization.email} · <Common.StatusBadge value={detail.organization.status}/></p><p className="mt-3 text-sm">Agents: {detail.agents.map((agent) => agent.name).join(', ') || 'None'}</p>{detail.wallet && <p className="mt-2 text-sm">Wallet balance: {detail.wallet.balance_credits} credits · {detail.wallet.transactions.length} recent transactions</p>}<h3 className="mb-2 mt-5 font-semibold">Organization access</h3><Common.DataTable busy={false} empty={!members.length} headings={['Name', 'Email', 'Role', 'Access', 'Action']}><>{members.map((member) => <tr key={member.id}><td>{member.name}</td><td>{member.email}</td><td>{member.role}</td><td>{member.membership_status}</td><td>{user.role === 'super_admin' && <Common.ConfirmActionButton ariaLabel={`Revoke ${member.email}`} danger description={`Remove ${member.email} from this organization?`} icon="delete" onConfirm={() => void workspaceApi.removeOrganizationMember(detail.organization.id, member.id).then(refreshAccess).catch((reason) => setError(Common.message(reason)))} title="Revoke organization access"/>}</td></tr>)}</></Common.DataTable>{user.role === 'super_admin' && <><h3 className="mb-2 mt-5 font-semibold">Invite organization admin or member</h3><Common.ConfirmingForm description={`Invite ${inviteEmail} as an organization ${inviteRole}?`} onConfirm={() => void workspaceApi.inviteOrganizationUser(detail.organization.id, inviteEmail, inviteRole).then((response) => { setAcceptUrl(response.data.accept_url); setInviteEmail(''); notify('Invitation created. Copy the acceptance link.'); return refreshAccess(); }).catch((reason) => setError(Common.message(reason)))} title="Confirm invitation"><div className="flex flex-wrap gap-2"><label className="min-w-56 flex-1 text-sm">Email<input aria-label="Invite email" autoComplete="off" className={`${Common.inputClass} mt-1`} onChange={(event) => setInviteEmail(event.target.value)} required type="email" value={inviteEmail}/></label><label className="text-sm">Role<Common.Select aria-label="Invitation role" className={`${Common.inputClass} mt-1`} onValueChange={(value) => setInviteRole(value as 'admin' | 'member')} value={inviteRole}><option value="admin">Admin</option><option value="member">Member</option></Common.Select></label></div><div className="cf-dialog__actions"><button className={Common.buttonClass} type="submit">Review invitation</button></div></Common.ConfirmingForm>{acceptUrl && <p className="break-all rounded bg-emerald-50 p-3 text-sm">Invitation link: <a className="text-indigo-700 underline" href={acceptUrl}>{acceptUrl}</a></p>}<h4 className="mb-2 mt-4 font-medium">Pending invitations</h4><Common.DataTable busy={false} empty={!invitations.length} headings={['Email', 'Role', 'Expires', 'Actions']}><>{invitations.map((invitation) => <tr key={invitation.id}><td>{invitation.email}</td><td>{invitation.role}</td><td>{new Date(invitation.expires_at).toLocaleString()}</td><td><Common.ConfirmActionButton ariaLabel={`Reissue invitation to ${invitation.email}`} description={`Reissue the invitation to ${invitation.email}?`} icon="edit" onConfirm={() => void workspaceApi.reissueInvitation(detail.organization.id, invitation.id).then((response) => { setAcceptUrl(response.data.accept_url); return refreshAccess(); }).catch((reason) => setError(Common.message(reason)))} title="Reissue invitation"/><Common.ConfirmActionButton ariaLabel={`Revoke invitation to ${invitation.email}`} danger description={`Revoke the pending invitation to ${invitation.email}?`} icon="delete" onConfirm={() => void workspaceApi.revokeInvitation(detail.organization.id, invitation.id).then(refreshAccess).catch((reason) => setError(Common.message(reason)))} title="Revoke invitation"/></td></tr>)}</></Common.DataTable></>}</> : <p className="cf-empty-state">Organization details are unavailable.</p>}
        </Common.AccessibleDialog>
    </>;
}

export function AgentsPage({ user, notify }: SectionProps) {
    const canManage = user.role === 'super_admin' || user.role === 'support';
    const [organizationId, setOrganizationId] = React.useState('');
    const [status, setStatus] = React.useState('');
    const [direction, setDirection] = React.useState('');
    const [type, setType] = React.useState('');
    const [search, setSearch] = React.useState('');
    const [page, setPage] = React.useState(1);
    const [perPage, setPerPage] = React.useState(10);
    const [sortBy, setSortBy] = React.useState('created_at');
    const [sortDirection, setSortDirection] = React.useState<'asc' | 'desc'>('desc');
    const [result, setResult] = React.useState<PaginatedResponse<Agent> | null>(null);
    const [error, setError] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const [formOpen, setFormOpen] = React.useState(false);
    const [editing, setEditing] = React.useState<Agent | null>(null);
    const [form, setForm] = React.useState<Record<string, string | boolean>>({ organization_id: '', code: '', name: '', phone_e164: '', voice_provider: 'demo', voice_id: '', voice_name: '', languages: 'en', call_direction: 'outbound', call_type: 'web', status: 'active', caller_memory_enabled: false, call_transfer_enabled: false, transfer_phone_e164: '' });

    const load = React.useCallback(async (pageNumber = 1, pageSize = perPage) => {
        setBusy(true);
        setError('');
        try {
            const response = await workspaceApi.agents({ organization_id: organizationId, status, call_direction: direction, call_type: type, search, page: pageNumber, per_page: pageSize, sort_by: sortBy, sort_dir: sortDirection });
            setResult(response);
            setPage(response.meta?.current_page ?? pageNumber);
        } catch (reason) { setError(Common.message(reason)); }
        finally { setBusy(false); }
    }, [organizationId, status, direction, type, search, perPage, sortBy, sortDirection]);
    React.useEffect(() => { void load(1); }, [organizationId, status, direction, type, search, perPage, sortBy, sortDirection]);

    const open = (agent?: Agent) => {
        setEditing(agent ?? null);
        setForm(agent ? { organization_id: agent.organization_id, code: agent.code, name: agent.name, phone_e164: agent.phone_e164 ?? '', voice_provider: agent.voice.provider ?? '', voice_id: agent.voice.id ?? '', voice_name: agent.voice.name ?? '', languages: agent.languages.join(', '), call_direction: agent.call_direction, call_type: agent.call_type, status: agent.status, caller_memory_enabled: agent.caller_memory_enabled, call_transfer_enabled: agent.call_transfer_enabled, transfer_phone_e164: agent.transfer_phone_e164 ?? '' } : { organization_id: '', code: '', name: '', phone_e164: '', voice_provider: 'demo', voice_id: '', voice_name: '', languages: 'en', call_direction: 'outbound', call_type: 'web', status: 'active', caller_memory_enabled: false, call_transfer_enabled: false, transfer_phone_e164: '' });
        setFormOpen(true);
    };
    const save = async () => {
        setBusy(true);
        try {
            await workspaceApi.saveAgent({ ...form, languages: String(form.languages).split(',').map((language) => language.trim()).filter(Boolean) }, editing?.id);
            notify(editing ? 'Agent updated.' : 'Agent created.');
            setFormOpen(false);
            await load(1);
        } catch (reason) { setError(Common.message(reason)); }
        finally { setBusy(false); }
    };
    const sort = (column: string) => { setSortDirection(sortBy === column && sortDirection === 'asc' ? 'desc' : 'asc'); setSortBy(column); };
    const fields = [['code', 'Code'], ['name', 'Name'], ['phone_e164', 'Phone E.164'], ['voice_provider', 'Voice provider'], ['voice_id', 'Voice ID'], ['voice_name', 'Voice name'], ['languages', 'Languages (comma separated)'], ['transfer_phone_e164', 'Transfer phone']];

    return <>
        <Common.Heading action={canManage && <button className={Common.buttonClass} onClick={() => open()} type="button"><Common.Icon name="plus" size={16}/>Add agent</button>} detail="Filter and manage voice agent configurations." title="Agents"/>
        <div className="cf-filter-row"><input aria-label="Search agents" className={Common.inputClass} onChange={(event) => setSearch(event.target.value)} placeholder="Search agents…" value={search}/><Common.AsyncSelect aria-label="Organization filter" clearable loadOptions={loadOrganizationOptions} onValueChange={setOrganizationId} placeholder="All organizations" value={organizationId}/><Common.Select aria-label="Status filter" className={Common.inputClass} onValueChange={(value) => setStatus(value)} value={status}><option value="">All statuses</option>{['active', 'inactive', 'draft'].map((value) => <option key={value}>{value}</option>)}</Common.Select><Common.Select aria-label="Direction filter" className={Common.inputClass} onValueChange={(value) => setDirection(value)} value={direction}><option value="">All directions</option>{['inbound', 'outbound', 'both'].map((value) => <option key={value}>{value}</option>)}</Common.Select><Common.Select aria-label="Call type filter" className={Common.inputClass} onValueChange={(value) => setType(value)} value={type}><option value="">All call types</option><option>sip</option><option>web</option></Common.Select></div>
        <Common.ErrorText error={error}/>
        <Common.DataTable busy={busy} empty={!result?.data.length} headings={[
            <Common.SortButton column="name" label="Name" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>,
            <Common.SortButton column="code" label="Code" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>, 'Organization',
            <Common.SortButton column="call_direction" label="Direction" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>,
            <Common.SortButton column="call_type" label="Type" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>,
            <Common.SortButton column="status" label="Status" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>, 'Actions',
        ]}>
            <>{result?.data.map((agent) => <tr key={agent.id}><td>{agent.name}</td><td>{agent.code}</td><td>{agent.organization?.name}</td><td>{agent.call_direction}</td><td>{agent.call_type}</td><td><Common.StatusBadge value={agent.status}/></td><td>{canManage && <><button aria-label={`Edit ${agent.name}`} className="cf-icon-action" onClick={() => open(agent)} title="Edit agent" type="button"><Common.Icon name="edit" size={16}/></button><Common.ConfirmActionButton ariaLabel={`Delete ${agent.name}`} description={`Delete ${agent.name}? Its history will remain available.`} danger icon="delete" onConfirm={() => void workspaceApi.deleteAgent(agent.id).then(() => load()).catch((reason) => setError(Common.message(reason)))} title="Delete agent"/></>}</td></tr>)}</>
        </Common.DataTable>
        {result && <Common.Pager page={page} lastPage={result.meta?.last_page ?? 1} perPage={perPage} setPage={(nextPage) => void load(nextPage)} setPerPage={(size) => { setPerPage(size); setPage(1); }}/>}
        <Common.AccessibleDialog description="Configure the voice agent and its organization, voice, direction, and transfer options." onClose={() => setFormOpen(false)} open={formOpen} title={editing ? 'Edit agent' : 'Add agent'}>
            <Common.ConfirmingForm busy={busy} description={`${editing ? 'Save changes to' : 'Create'} ${String(form.name || 'this agent')}?`} onConfirm={() => void save()} title={editing ? 'Confirm agent changes' : 'Confirm new agent'}>
                <div className="cf-agent-form-grid"><label>Organization<Common.AsyncSelect aria-label="Agent organization" className={Common.inputClass} loadOptions={loadOrganizationOptions} onValueChange={(value) => setForm({ ...form, organization_id: value })} placeholder="Choose organization" required selectedOption={editing?.organization ? { value: editing.organization.id, label: editing.organization.name } : undefined} value={String(form.organization_id)}/></label>{fields.map(([key, label]) => <label key={key}>{label}<input autoComplete="off" className={Common.inputClass} onChange={(event) => setForm({ ...form, [key]: event.target.value })} required={['code', 'name'].includes(key)} value={String(form[key] ?? '')}/></label>)}<label>Direction<Common.Select className={Common.inputClass} onValueChange={(value) => setForm({ ...form, call_direction: value })} value={String(form.call_direction)}>{['inbound', 'outbound', 'both'].map((value) => <option key={value}>{value}</option>)}</Common.Select></label><label>Call type<Common.Select className={Common.inputClass} onValueChange={(value) => setForm({ ...form, call_type: value })} value={String(form.call_type)}><option>web</option><option>sip</option></Common.Select></label><label>Status<Common.Select className={Common.inputClass} onValueChange={(value) => setForm({ ...form, status: value })} value={String(form.status)}>{['active', 'inactive', 'draft'].map((value) => <option key={value}>{value}</option>)}</Common.Select></label>{(['caller_memory_enabled', 'call_transfer_enabled'] as const).map((key) => <Common.ToggleSwitch checked={Boolean(form[key])} className="cf-agent-form-grid__toggle" key={key} label={key.replaceAll('_', ' ')} onChange={(checked) => setForm({ ...form, [key]: checked })}/>)}</div>
                <div className="cf-dialog__actions"><button className={Common.secondaryButton} onClick={() => setFormOpen(false)} type="button">Cancel</button><button className={Common.buttonClass} disabled={busy} type="submit">Review changes</button></div>
            </Common.ConfirmingForm>
        </Common.AccessibleDialog>
    </>;
}
