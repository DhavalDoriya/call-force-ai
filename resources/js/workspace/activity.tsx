import * as React from 'react';
import * as Common from './components';
import type { Agent } from '../types';
import type { Campaign } from '../lib/console';
import { workspaceApi, type AuditLogEntry, type CampaignContact, type CampaignDetail, type CampaignProgress } from '../lib/workspace';
import type { SectionProps } from './types';

export function AuditLogPage() {
    const [entries, setEntries] = React.useState<AuditLogEntry[]>([]);
    const [selectedEntry, setSelectedEntry] = React.useState<AuditLogEntry | null>(null);
    const [action, setAction] = React.useState('');
    const [entityType, setEntityType] = React.useState('');
    const [from, setFrom] = React.useState('');
    const [to, setTo] = React.useState('');
    const [actor, setActor] = React.useState('');
    const [perPage, setPerPage] = React.useState(10);
    const [sortBy, setSortBy] = React.useState('created_at');
    const [sortDirection, setSortDirection] = React.useState<'asc' | 'desc'>('desc');
    const [page, setPage] = React.useState(1);
    const [lastPage, setLastPage] = React.useState(1);
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState('');
    const load = React.useCallback(async (pageNumber = 1) => {
        setBusy(true);
        setError('');
        try {
            const result = await workspaceApi.auditLogs({ action, entity_type: entityType, actor, from, to, page: pageNumber, per_page: perPage, sort_by: sortBy, sort_dir: sortDirection });
            setEntries(result.data);
            setPage(result.meta.current_page);
            setLastPage(result.meta.last_page);
        } catch (reason) {
            setError(Common.message(reason));
        } finally {
            setBusy(false);
        }
    }, [action, entityType, actor, from, to, perPage, sortBy, sortDirection]);
    React.useEffect(() => { void load(); }, [load]);
    const auditFields = selectedEntry
        ? [...new Set([...Object.keys(selectedEntry.old_values ?? {}), ...Object.keys(selectedEntry.new_values ?? {})])]
        : [];
    const changedFieldCount = selectedEntry
        ? auditFields.filter((field) => JSON.stringify(selectedEntry.old_values?.[field]) !== JSON.stringify(selectedEntry.new_values?.[field])).length
        : 0;

    return <><Common.Heading title="Audit log" detail="Review administrative changes and the fields that changed." />
        <div className="cf-filter-row">
            <input aria-label="Audit action filter" className={Common.inputClass} onChange={(event) => setAction(event.target.value)} placeholder="Action (for example agent.updated)" value={action} />
            <input aria-label="Audit entity filter" className={Common.inputClass} onChange={(event) => setEntityType(event.target.value)} placeholder="Entity type" value={entityType} />
            <input aria-label="Audit user filter" className={Common.inputClass} onChange={(event) => setActor(event.target.value)} placeholder="Actor name or email" value={actor} />
            <Common.DateRangeFilter from={from} label="Audit date" onChange={(start, end) => { setFrom(start); setTo(end); }} to={to}/>
        </div>
        <Common.ErrorText error={error} />
        <Common.DataTable busy={busy} empty={!entries.length} headings={[<Common.SortButton column="created_at" label="Date" onSort={(column) => { setSortDirection(sortBy === column && sortDirection === 'asc' ? 'desc' : 'asc'); setSortBy(column); }} sortBy={sortBy} sortDirection={sortDirection}/>, <Common.SortButton column="action" label="Action" onSort={(column) => { setSortDirection(sortBy === column && sortDirection === 'asc' ? 'desc' : 'asc'); setSortBy(column); }} sortBy={sortBy} sortDirection={sortDirection}/>, <Common.SortButton column="entity_type" label="Record" onSort={(column) => { setSortDirection(sortBy === column && sortDirection === 'asc' ? 'desc' : 'asc'); setSortBy(column); }} sortBy={sortBy} sortDirection={sortDirection}/>, 'User', 'Changes']}>
            <>{entries.map((entry) => <tr key={entry.id}>
                <td className="p-3">{new Date(entry.created_at).toLocaleString()}</td>
                <td className="p-3">{entry.action}</td>
                <td className="p-3">{entry.entity_type.split('\\').at(-1)}<span className="block text-xs text-slate-500">{entry.entity_id ?? '—'}</span></td>
                <td className="p-3">{entry.user?.name ?? 'System'}</td>
                <td className="p-3"><button aria-label={`View changes for ${entry.action}`} className="cf-icon-action cf-audit-view" onClick={() => setSelectedEntry(entry)} title="View change details" type="button"><Common.Icon name="view" size={16}/><span>View</span></button></td>
            </tr>)}</>
        </Common.DataTable>
        <Common.Pager page={page} lastPage={lastPage} perPage={perPage} setPage={(pageNumber) => void load(pageNumber)} setPerPage={(size) => { setPerPage(size); setPage(1); }}/>
        <Common.AccessibleDialog className="cf-dialog--wide" description="The saved values before and after this audit event." onClose={() => setSelectedEntry(null)} open={selectedEntry !== null} title="Audit change details">
            {selectedEntry && <><div className="cf-audit-summary"><span><strong>Action</strong>{selectedEntry.action}</span><span><strong>Record</strong>{selectedEntry.entity_type.split('\\').at(-1)} · {selectedEntry.entity_id ?? '—'}</span><span><strong>Changed by</strong>{selectedEntry.user?.name ?? 'System'}{selectedEntry.user?.email ? ` · ${selectedEntry.user.email}` : ''}</span><span><strong>Date</strong>{new Date(selectedEntry.created_at).toLocaleString()}</span></div><div className="cf-audit-change-count">{changedFieldCount > 0 ? <><span className="cf-audit-change-count__dot"/>{changedFieldCount} {changedFieldCount === 1 ? 'field' : 'fields'} changed</> : 'No field changes recorded'}</div><div className="cf-audit-diff"><section className="cf-audit-diff__before"><h3><span>Before</span><span className="cf-audit-diff__caption">Previous values</span></h3>{auditFields.length ? <dl>{auditFields.map((field) => <div className={`cf-audit-field ${JSON.stringify(selectedEntry.old_values?.[field]) !== JSON.stringify(selectedEntry.new_values?.[field]) ? 'is-changed' : ''}`} key={field}><dt>{field.replaceAll('_', ' ')}</dt><dd>{Common.auditValue(selectedEntry.old_values?.[field])}</dd></div>)}</dl> : <p className="cf-audit-no-values">No previous fields recorded.</p>}</section><section className="cf-audit-diff__after"><h3><span>After</span><span className="cf-audit-diff__caption">Saved values</span></h3>{auditFields.length ? <dl>{auditFields.map((field) => <div className={`cf-audit-field ${JSON.stringify(selectedEntry.old_values?.[field]) !== JSON.stringify(selectedEntry.new_values?.[field]) ? 'is-changed' : ''}`} key={field}><dt>{field.replaceAll('_', ' ')}</dt><dd>{Common.auditValue(selectedEntry.new_values?.[field])}</dd></div>)}</dl> : <p className="cf-audit-no-values">No new fields recorded.</p>}</section></div><div className="cf-dialog__actions"><button className={Common.buttonClass} onClick={() => setSelectedEntry(null)} type="button">Done</button></div></>}
        </Common.AccessibleDialog>
    </>;
}

export function CampaignsPage({ user, notify, organizationId }: SectionProps) {
    const admin = user.account_type === 'staff';
    const canManageOrganizationCampaigns = user.account_type === 'organization'
        && user.organizations?.find((organization) => organization.id === organizationId)?.role !== 'member'
        && user.role !== 'organization_member';
    const [status, setStatus] = React.useState('');
    const [search, setSearch] = React.useState('');
    const [campaigns, setCampaigns] = React.useState<Campaign[]>([]);
    const [selected, setSelected] = React.useState<CampaignDetail | null>(null);
    const [progress, setProgress] = React.useState<CampaignProgress | null>(null);
    const [contacts, setContacts] = React.useState<CampaignContact[]>([]);
    const [contactsPage, setContactsPage] = React.useState(1);
    const [contactsLastPage, setContactsLastPage] = React.useState(1);
    const [contactsPerPage, setContactsPerPage] = React.useState(10);
    const [page, setPage] = React.useState(1);
    const [lastPage, setLastPage] = React.useState(1);
    const [perPage, setPerPage] = React.useState(10);
    const [sortBy, setSortBy] = React.useState('created_at');
    const [sortDirection, setSortDirection] = React.useState<'asc' | 'desc'>('desc');
    const [error, setError] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const [agents, setAgents] = React.useState<Agent[]>([]);
    const [phones, setPhones] = React.useState<Array<{ id: string; phone_e164: string; label: string | null }>>([]);
    const [create, setCreate] = React.useState(false);
    const [pendingAction, setPendingAction] = React.useState<{ campaign: Campaign; verb: 'start' | 'pause' | 'resume' | 'stop' } | null>(null);
    const [confirmCreate, setConfirmCreate] = React.useState(false);
    const [form, setForm] = React.useState({ name: '', description: '', agent_id: '', outbound_number_id: '' });

    const load = React.useCallback(async (pageNo = 1) => {
        setBusy(true);
        try {
            const response = await workspaceApi.campaigns(admin, { status, search, page: pageNo, per_page: perPage, sort_by: sortBy, sort_dir: sortDirection, organization_id: admin ? undefined : organizationId });
            setCampaigns(response.data);
            setPage(response.meta?.current_page ?? pageNo);
            setLastPage(response.meta?.last_page ?? 1);
        } catch (reason) {
            setError(Common.message(reason));
        } finally {
            setBusy(false);
        }
    }, [admin, status, search, organizationId, perPage, sortBy, sortDirection]);
    React.useEffect(() => { void load(); }, [load]);
    React.useEffect(() => {
        if (admin) return;
        void Promise.all([workspaceApi.organizationAgents(organizationId, { per_page: 100 }), workspaceApi.phoneNumbers(organizationId, { per_page: 100 })])
            .then(([agentRows, phoneRows]) => { setAgents(agentRows.data); setPhones(phoneRows.data); })
            .catch((reason) => setError(Common.message(reason)));
    }, [admin, organizationId]);

    const open = async (item: Campaign) => {
        setBusy(true);
        setError('');
        setSelected({ ...item } as CampaignDetail);
        setProgress(null);
        setContacts([]);
        setContactsPage(1);
        setContactsLastPage(1);
        setContactsPerPage(10);
        try {
            const campaign = await workspaceApi.campaign(item.id, admin);
            setSelected(campaign.data);
            const [counts, rows] = await Promise.allSettled([workspaceApi.campaignProgress(item.id, admin), workspaceApi.campaignContacts(item.id, admin, { page: 1, per_page: contactsPerPage })]);
            if (counts.status === 'fulfilled') setProgress(counts.value.data);
            if (rows.status === 'fulfilled') {
                setContacts(rows.value.data);
                setContactsPage(rows.value.meta.current_page);
                setContactsLastPage(rows.value.meta.last_page);
            }
            if (counts.status === 'rejected' || rows.status === 'rejected') setError('Campaign details loaded, but progress or contact data is temporarily unavailable.');
        } catch (reason) {
            setError(Common.message(reason));
        } finally {
            setBusy(false);
        }
    };
    React.useEffect(() => {
        if (!selected || !['queued', 'running', 'paused'].includes(selected.status)) return;
        let refreshing = false;
        const timer = window.setInterval(() => {
            if (refreshing) return;
            refreshing = true;
            void Promise.all([
                workspaceApi.campaign(selected.id, admin),
                workspaceApi.campaignProgress(selected.id, admin),
                workspaceApi.campaignContacts(selected.id, admin, { page: contactsPage, per_page: contactsPerPage }),
            ]).then(([campaignResponse, progressResponse, contactsResponse]) => {
                setSelected(campaignResponse.data);
                setProgress(progressResponse.data);
                setContacts(contactsResponse.data);
                setContactsPage(contactsResponse.meta.current_page);
                setContactsLastPage(contactsResponse.meta.last_page);
            }).catch(() => undefined).finally(() => { refreshing = false; });
        }, 5000);
        return () => window.clearInterval(timer);
    }, [selected, admin, contactsPage, contactsPerPage]);
    const action = async (campaign: Campaign, verb: 'start' | 'pause' | 'resume' | 'stop') => {
        setBusy(true);
        try {
            await workspaceApi.campaignAction(campaign.id, verb, admin);
            notify(`Campaign ${verb} request completed.`);
            await load();
            if (selected?.id === campaign.id) await open(campaign);
        } catch (reason) {
            setError(Common.message(reason));
        } finally {
            setBusy(false);
        }
    };
    const sort = (column: string) => { setSortDirection(sortBy === column && sortDirection === 'asc' ? 'desc' : 'asc'); setSortBy(column); };
    const save = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        try {
            const response = await workspaceApi.saveCampaign({ ...form, organization_id: organizationId });
            setCreate(false);
            notify('Campaign created. Import a contact file before starting it.');
            await load();
            await open(response.data);
        } catch (reason) {
            setError(Common.message(reason));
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
            setError(Common.message(reason));
        } finally {
            setBusy(false);
        }
    };

    return <>
        <Common.Heading title="Campaigns" detail={admin ? 'History, progress and permitted controls.' : 'Create and manage outbound campaigns.'}
            action={canManageOrganizationCampaigns && <button className={Common.buttonClass} onClick={() => setCreate(true)} type="button"><Common.Icon name="plus" size={16}/>New campaign</button>} />
        {admin && <div className="mb-3 grid gap-2 sm:grid-cols-3"><input aria-label="Search campaigns" className={Common.inputClass} onChange={(event) => setSearch(event.target.value)} placeholder="Search campaigns" value={search} /><select aria-label="Campaign status" className={Common.inputClass} onChange={(event) => setStatus(event.target.value)} value={status}><option value="">All statuses</option>{['draft', 'queued', 'running', 'paused', 'stopped', 'completed', 'failed'].map((item) => <option key={item}>{item}</option>)}</select></div>}
        <Common.AccessibleDialog onClose={() => setCreate(false)} open={create} title="Create campaign" description="Choose the outbound agent and caller ID for this campaign."><form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); setConfirmCreate(true); }}><h3 className="font-semibold sm:col-span-2">Campaign details</h3>
            <label className="text-sm">Name<input className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, name: event.target.value })} required value={form.name} /></label>
            <label className="text-sm">Description<input className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, description: event.target.value })} value={form.description} /></label>
            <label className="text-sm">Agent<select className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, agent_id: event.target.value })} required value={form.agent_id}><option value="">Choose agent</option>{agents.filter((agent) => ['outbound', 'both'].includes(agent.call_direction) && agent.status === 'active').map((agent) => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label>
            <label className="text-sm">Outbound number<select className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, outbound_number_id: event.target.value })} required value={form.outbound_number_id}><option value="">Choose number</option>{phones.map((phone) => <option key={phone.id} value={phone.id}>{phone.label ? `${phone.label} · ` : ''}{phone.phone_e164}</option>)}</select></label>
            <div className="cf-dialog__actions sm:col-span-2"><button className={Common.secondaryButton} onClick={() => setCreate(false)} type="button">Cancel</button><button className={Common.buttonClass} disabled={busy}>Create campaign</button></div>
        </form></Common.AccessibleDialog>
        <Common.ErrorText error={error} />
        <Common.DataTable busy={busy} empty={!campaigns.length} headings={[<Common.SortButton column="name" label="Campaign" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>, 'Organization', <Common.SortButton column="status" label="Status" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>, <Common.SortButton column="contact_count" label="Contacts" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>, 'Actions']}>
            <>{campaigns.map((campaign) => <tr key={campaign.id}><td>{campaign.name}</td><td>{campaign.organization?.name ?? 'My organization'}</td><td><Common.StatusBadge value={campaign.status}/></td><td>{campaign.contact_count}</td><td><div className="flex flex-wrap gap-1"><button aria-label={`View ${campaign.name}`} className="cf-icon-action" onClick={() => void open(campaign)} title="View details" type="button"><Common.Icon name="view" size={16}/></button>{(admin || canManageOrganizationCampaigns ? campaignActions(campaign) : []).map((verb) => <button className={Common.secondaryButton} disabled={busy} key={verb} onClick={() => setPendingAction({ campaign, verb })} type="button">{verb}</button>)}</div></td></tr>)}</>
        </Common.DataTable>
        <Common.Pager page={page} lastPage={lastPage} perPage={perPage} setPage={(pageNo) => void load(pageNo)} setPerPage={(size) => { setPerPage(size); setPage(1); }}/>
        <Common.ConfirmationDialog description={pendingAction?.verb === 'stop' ? `Stop campaign ${pendingAction.campaign.name}? Pending contacts will be cancelled.` : `Confirm ${pendingAction?.verb} for campaign ${pendingAction?.campaign.name}?`} danger={pendingAction?.verb === 'stop'} onCancel={() => setPendingAction(null)} onConfirm={() => { if (pendingAction) void action(pendingAction.campaign, pendingAction.verb); setPendingAction(null); }} open={Boolean(pendingAction)} title={`Confirm ${pendingAction?.verb ?? 'campaign action'}`} confirmLabel={pendingAction?.verb ?? 'Confirm'} busy={busy}/>
        <Common.ConfirmationDialog description={`Create ${form.name || 'this campaign'} with the selected agent and outbound number?`} onCancel={() => setConfirmCreate(false)} onConfirm={() => { setConfirmCreate(false); void save({ preventDefault: () => undefined } as React.FormEvent); }} open={confirmCreate} title="Confirm campaign creation" confirmLabel="Create campaign" busy={busy}/>
        {selected && <Common.AccessibleDialog className="cf-dialog--wide" onClose={() => setSelected(null)} open={Boolean(selected)} title={selected.name} description="Campaign progress and contact outcomes."><div className="cf-detail-panel"><div className="cf-detail-panel__heading"><div><div className="cf-detail-panel__meta"><Common.StatusBadge value={selected.status}/><span>{selected.contact_count} contacts</span><span>{selected.outbound_number}</span></div></div><div className="flex flex-wrap gap-2">{(admin || canManageOrganizationCampaigns ? campaignActions(selected) : []).map((verb) => <button className={Common.secondaryButton} key={verb} onClick={() => setPendingAction({ campaign: selected, verb })} type="button">{verb}</button>)}<Common.ExportDialogButton filters={ [['Campaign', selected.name], ['Status', selected.status]] } onDownload={() => void workspaceApi.exportCampaign(selected.id, admin).catch((reason) => setError(Common.message(reason)))} scope={`Contacts and outcomes for ${selected.name}`} title="Export campaign report"/><button className={Common.secondaryButton} onClick={() => setSelected(null)} type="button">Close</button></div></div>
            {progress && <div className="my-3 flex flex-wrap gap-3 text-sm">{Object.entries(progress.by_status).map(([key, value]) => <span className="rounded bg-slate-100 px-2 py-1" key={key}>{key}: {value}</span>)}</div>}
            {canManageOrganizationCampaigns && selected.status === 'draft' && <label className="my-2 inline-block cursor-pointer rounded border border-slate-300 px-3 py-2 text-sm">Import contacts<input accept=".csv,.txt,.xlsx" className="hidden" onChange={(event) => void importFile(event.target.files?.[0])} type="file" /></label>}
            <Common.DataTable busy={false} empty={!contacts.length} headings={['Phone', 'Name', 'Status', 'Attempts', 'Duration', 'Failure reason']}><>{contacts.map((contact) => <tr key={contact.id}><td className="p-3">{contact.phone_e164}</td><td className="p-3">{contact.name ?? '—'}</td><td className="p-3"><Common.StatusBadge value={contact.status}/></td><td className="p-3">{contact.attempts}</td><td className="p-3">{contact.duration_seconds}s</td><td className="p-3">{contact.last_failure_reason ?? '—'}</td></tr>)}</></Common.DataTable>
            <Common.Pager page={contactsPage} lastPage={contactsLastPage} perPage={contactsPerPage} setPage={(pageNumber) => {
                if (!selected) return;
                void workspaceApi.campaignContacts(selected.id, admin, { page: pageNumber, per_page: contactsPerPage }).then((response) => {
                    setContacts(response.data);
                    setContactsPage(response.meta.current_page);
                    setContactsLastPage(response.meta.last_page);
                }).catch((reason) => setError(Common.message(reason)));
            }} setPerPage={(size) => {
                setContactsPerPage(size);
                setContactsPage(1);
                if (!selected) return;
                void workspaceApi.campaignContacts(selected.id, admin, { page: 1, per_page: size }).then((response) => {
                    setContacts(response.data);
                    setContactsPage(response.meta.current_page);
                    setContactsLastPage(response.meta.last_page);
                }).catch((reason) => setError(Common.message(reason)));
            }}/>
            {selected.import_summary?.rejected_rows?.length ? <details className="mt-2 text-sm"><summary>Rejected import rows ({selected.import_summary.rejected_rows.length})</summary><ul className="mt-2 list-inside list-disc">{selected.import_summary.rejected_rows.map((row) => <li key={`${row.row}-${row.phone}`}>Row {row.row}: {row.phone ?? '(empty)'} — {row.reason}</li>)}</ul></details> : null}
        </div></Common.AccessibleDialog>}
    </>;
}

export function campaignActions(campaign: Campaign): Array<'start'|'pause'|'resume'|'stop'> { if (campaign.status==='draft') return ['start']; if (campaign.status==='queued'||campaign.status==='running') return ['pause','stop']; if (campaign.status==='paused') return ['resume','stop']; return []; }
