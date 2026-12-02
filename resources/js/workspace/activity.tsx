import * as React from 'react';
import * as Common from './components';
import { CampaignDetailsPage } from './campaign-details';
import type { Agent } from '../types';
import type { Campaign } from '../lib/console';
import { workspaceApi, type AuditLogEntry, type CampaignContact, type CampaignDetail, type CampaignProgress } from '../lib/workspace';
import type { IconName, SectionProps } from './types';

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

export function CampaignsPage({ user, notify, organizationId, campaignId, onCampaignNavigate, onCampaignBack }: SectionProps & { campaignId: string; onCampaignNavigate: (id: string) => void; onCampaignBack: () => void }) {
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
    const [contactsTotal, setContactsTotal] = React.useState(0);
    const [contactsLoading, setContactsLoading] = React.useState(false);
    const [contactsError, setContactsError] = React.useState('');
    const [contactSearch, setContactSearch] = React.useState('');
    const [contactSearchQuery, setContactSearchQuery] = React.useState('');
    const [contactStatus, setContactStatus] = React.useState('');
    const [contactsRefreshKey, setContactsRefreshKey] = React.useState(0);
    const [page, setPage] = React.useState(1);
    const [lastPage, setLastPage] = React.useState(1);
    const [perPage, setPerPage] = React.useState(10);
    const campaignListPage = React.useRef(page);
    campaignListPage.current = page;
    const [sortBy, setSortBy] = React.useState('created_at');
    const [sortDirection, setSortDirection] = React.useState<'asc' | 'desc'>('desc');
    const [error, setError] = React.useState('');
    const [detailsError, setDetailsError] = React.useState('');
    const [detailRefreshKey, setDetailRefreshKey] = React.useState(0);
    const [busy, setBusy] = React.useState(false);
    const [agents, setAgents] = React.useState<Agent[]>([]);
    const [phones, setPhones] = React.useState<Array<{ id: string; phone_e164: string; label: string | null }>>([]);
    const campaignDetailRequest = React.useRef(0);
    const contactRequest = React.useRef(0);
    const [campaignOptionsLoading, setCampaignOptionsLoading] = React.useState(!admin);
    const [campaignOptionsError, setCampaignOptionsError] = React.useState('');
    const [create, setCreate] = React.useState(false);
    const [pendingAction, setPendingAction] = React.useState<{ campaign: Campaign; verb: 'start' | 'pause' | 'resume' | 'stop' } | null>(null);
    const [confirmCreate, setConfirmCreate] = React.useState(false);
    const [form, setForm] = React.useState({ name: '', description: '', agent_id: '', outbound_number_id: '' });

    React.useEffect(() => {
        const timer = window.setTimeout(() => {
            setContactSearchQuery(contactSearch.trim());
            setContactsPage(1);
        }, 250);

        return () => window.clearTimeout(timer);
    }, [contactSearch]);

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
    React.useEffect(() => { if (!campaignId) void load(campaignListPage.current); }, [campaignId, load]);
    React.useEffect(() => {
        if (admin || campaignId) return;
        let active = true;
        setCampaignOptionsLoading(true);
        setCampaignOptionsError('');
        void Promise.all([workspaceApi.organizationAgents(organizationId, { per_page: 100 }), workspaceApi.phoneNumbers(organizationId, { per_page: 100 })])
            .then(([agentRows, phoneRows]) => { if (active) { setAgents(agentRows.data); setPhones(phoneRows.data); } })
            .catch((reason) => { if (active) { const message = Common.message(reason); setCampaignOptionsError(message); setError(message); } })
            .finally(() => { if (active) setCampaignOptionsLoading(false); });
        return () => { active = false; };
    }, [admin, organizationId, campaignId]);

    const open = (item: Campaign) => {
        setDetailsError('');
        setSelected({ ...item } as CampaignDetail);
        setProgress(null);
        setContacts([]);
        setContactsTotal(0);
        setContactsError('');
        setContactSearch('');
        setContactSearchQuery('');
        setContactStatus('');
        setContactsPage(1);
        setContactsLastPage(1);
        setContactsPerPage(10);
        onCampaignNavigate(item.id);
    };
    React.useEffect(() => {
        if (!campaignId) {
            setSelected(null);
            setProgress(null);
            return;
        }

        let active = true;
        const requestId = ++campaignDetailRequest.current;
        setDetailsError('');
        setProgress(null);
        setSelected((current) => current?.id === campaignId ? current : null);
        setBusy(true);
        void Promise.allSettled([
            workspaceApi.campaign(campaignId, admin),
            workspaceApi.campaignProgress(campaignId, admin),
        ]).then(([campaign, counts]) => {
            if (!active || requestId !== campaignDetailRequest.current) return;
            if (campaign.status === 'fulfilled') setSelected(campaign.value.data);
            if (counts.status === 'fulfilled') setProgress(counts.value.data);
            if (campaign.status === 'rejected' || counts.status === 'rejected') {
                setDetailsError('Campaign details or progress could not be loaded. Retry or return to the campaigns list.');
            }
        }).finally(() => {
            if (active && requestId === campaignDetailRequest.current) setBusy(false);
        });

        return () => {
            active = false;
            campaignDetailRequest.current += 1;
        };
    }, [campaignId, admin, organizationId, detailRefreshKey]);
    const selectedCampaignId = selected?.id;
    const selectedCampaignStatus = selected?.status;
    React.useEffect(() => {
        if (!selectedCampaignId) return;
        let active = true;
        const requestId = ++contactRequest.current;
        setContactsLoading(true);
        setContactsError('');

        void workspaceApi.campaignContacts(selectedCampaignId, admin, {
            page: contactsPage,
            per_page: contactsPerPage,
            search: contactSearchQuery,
            status: contactStatus,
        }).then((response) => {
            if (!active || requestId !== contactRequest.current) return;
            setContacts(response.data);
            setContactsPage(response.meta.current_page);
            setContactsLastPage(response.meta.last_page);
            setContactsTotal(response.meta.total);
        }).catch((reason) => {
            if (active && requestId === contactRequest.current) setContactsError(Common.message(reason));
        }).finally(() => {
            if (active && requestId === contactRequest.current) setContactsLoading(false);
        });

        return () => { active = false; };
    }, [selectedCampaignId, contactsPage, contactsPerPage, contactSearchQuery, contactStatus, contactsRefreshKey, admin]);
    React.useEffect(() => {
        const pausedCallInFlight = selectedCampaignStatus === 'paused' && (progress?.active_contacts.length ?? 0) > 0;
        if (!selectedCampaignId || (!['queued', 'running'].includes(selectedCampaignStatus ?? '') && !pausedCallInFlight)) return;
        let refreshing = false;
        let active = true;
        let refreshCount = 0;
        const isRunning = selectedCampaignStatus === 'running' || pausedCallInFlight;
        const pollInterval = isRunning ? 2000 : 3000;
        const contactRefreshEvery = 5;
        // A queued campaign can become running as soon as a worker claims its first contact.
        // Refresh its status promptly, then keep the running campaign metadata on a slow cadence.
        const campaignRefreshEvery = isRunning ? 30_000 / pollInterval : 1;
        const timer = window.setInterval(() => {
            if (refreshing) return;
            refreshing = true;
            void (async () => {
                try {
                    const [progressResponse, campaignResponse] = await Promise.all([
                        workspaceApi.campaignProgress(selectedCampaignId, admin),
                        refreshCount % campaignRefreshEvery === 0
                            ? workspaceApi.campaign(selectedCampaignId, admin)
                            : Promise.resolve(null),
                    ]);
                    if (!active) return;
                    setProgress((current) => {
                        const next = progressResponse.data;
                        return current && current.total === next.total
                            && JSON.stringify(current.by_status) === JSON.stringify(next.by_status)
                            && JSON.stringify(current.active_contacts) === JSON.stringify(next.active_contacts)
                            && JSON.stringify(current.recent_activity) === JSON.stringify(next.recent_activity)
                            ? current
                            : next;
                    });
                    if (campaignResponse) {
                        setSelected((current) => current
                            && current.status === campaignResponse.data.status
                            && current.contact_count === campaignResponse.data.contact_count
                            ? current
                            : campaignResponse.data);
                    }
                    refreshCount += 1;
                    if (refreshCount % contactRefreshEvery === 0) {
                        const contactsResponse = await workspaceApi.campaignContacts(selectedCampaignId, admin, {
                            page: contactsPage,
                            per_page: contactsPerPage,
                            search: contactSearchQuery,
                            status: contactStatus,
                        });
                        if (!active) return;
                        setContacts(contactsResponse.data);
                        setContactsPage(contactsResponse.meta.current_page);
                        setContactsLastPage(contactsResponse.meta.last_page);
                        setContactsTotal(contactsResponse.meta.total);
                    }
                } catch {
                    // Keep the last successful progress visible during temporary network failures.
                } finally {
                    refreshing = false;
                }
            })();
        }, pollInterval);
        return () => {
            active = false;
            window.clearInterval(timer);
        };
    }, [selectedCampaignId, selectedCampaignStatus, admin, contactsPage, contactsPerPage, contactSearchQuery, contactStatus, progress?.active_contacts.length]);
    const action = async (campaign: Campaign, verb: 'start' | 'pause' | 'resume' | 'stop') => {
        setBusy(true);
        try {
            await workspaceApi.campaignAction(campaign.id, verb, admin);
            notify(`Campaign ${verb} request completed.`);
            if (campaignId) {
                const [updatedCampaign, updatedProgress] = await Promise.all([
                    workspaceApi.campaign(campaign.id, admin),
                    workspaceApi.campaignProgress(campaign.id, admin),
                ]);
                setSelected(updatedCampaign.data);
                setProgress(updatedProgress.data);
            } else {
                await load();
            }
        } catch (reason) {
            if (campaignId) setDetailsError(Common.message(reason));
            else setError(Common.message(reason));
        } finally {
            setBusy(false);
        }
    };
    const sort = (column: string) => { setSortDirection(sortBy === column && sortDirection === 'asc' ? 'desc' : 'asc'); setSortBy(column); };
    const backToCampaigns = (): void => {
        campaignDetailRequest.current += 1;
        setBusy(false);
        onCampaignBack();
    };
    const save = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        try {
            const response = await workspaceApi.saveCampaign({ ...form, organization_id: organizationId });
            setCreate(false);
            notify('Campaign created. Import a contact file before starting it.');
            await load();
            open(response.data);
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
            setContactsRefreshKey((key) => key + 1);
            const [refreshedCampaign, refreshedProgress] = await Promise.all([
                workspaceApi.campaign(selected.id, admin),
                workspaceApi.campaignProgress(selected.id, admin),
            ]);
            setSelected(refreshedCampaign.data);
            setProgress(refreshedProgress.data);
        } catch (reason) {
            setError(Common.message(reason));
        } finally {
            setBusy(false);
        }
    };

    return <>
        {campaignId ? selected ? <CampaignDetailsPage
            busy={busy}
            campaign={selected}
            campaignActions={campaignActions}
            canImport={canManageOrganizationCampaigns}
            contactSearch={contactSearch}
            contactStatus={contactStatus}
            contacts={contacts}
            contactsError={contactsError}
            contactsLastPage={contactsLastPage}
            contactsLoading={contactsLoading}
            contactsPage={contactsPage}
            contactsPerPage={contactsPerPage}
            contactsTotal={contactsTotal}
            detailsError={detailsError}
            onBack={backToCampaigns}
            onCampaignAction={(campaign, verb) => setPendingAction({ campaign, verb })}
            onExport={() => void workspaceApi.exportCampaign(selected.id, admin).catch((reason) => setDetailsError(Common.message(reason)))}
            onImport={(file) => void importFile(file)}
            onPageChange={setContactsPage}
            onPerPageChange={(size) => { setContactsPerPage(size); setContactsPage(1); }}
            onRetryContacts={() => setContactsRefreshKey((key) => key + 1)}
            onRetryDetails={() => setDetailRefreshKey((key) => key + 1)}
            onSearch={setContactSearch}
            onStatusChange={(value) => { setContactStatus(value); setContactsPage(1); }}
            progress={progress}
        /> : <div className="cf-campaign-route-loading"><button className="cf-button cf-button--secondary" onClick={backToCampaigns} type="button"><Common.Icon name="previous" size={15}/>Campaigns</button>{detailsError ? <div className="cf-campaign-inline-error" role="alert">{detailsError}<button className="cf-button cf-button--secondary" onClick={() => setDetailRefreshKey((key) => key + 1)} type="button">Retry</button></div> : <p role="status"><span className="cf-spinner"/>Loading campaign…</p>}</div> : <>
            <Common.Heading title="Campaigns" detail={admin ? 'History, progress and permitted controls.' : 'Create and manage outbound campaigns.'}
                action={canManageOrganizationCampaigns && <button className={Common.buttonClass} onClick={() => setCreate(true)} type="button"><Common.Icon name="plus" size={16}/>New campaign</button>} />
            {admin && <div className="mb-3 grid gap-2 sm:grid-cols-3"><input aria-label="Search campaigns" className={Common.inputClass} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search campaigns" value={search} /><Common.Select aria-label="Campaign status" className={Common.inputClass} onValueChange={(value) => { setStatus(value); setPage(1); }} value={status}><option value="">All statuses</option>{['draft', 'queued', 'running', 'paused', 'stopped', 'completed', 'failed'].map((item) => <option key={item}>{item}</option>)}</Common.Select></div>}
            <Common.AccessibleDialog onClose={() => setCreate(false)} open={create} title="Create campaign" description="Choose the outbound agent and caller ID for this campaign."><form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); setConfirmCreate(true); }}><h3 className="font-semibold sm:col-span-2">Campaign details</h3>
                <label className="text-sm">Name<input className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, name: event.target.value })} required value={form.name} /></label>
                <label className="text-sm">Description<input className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, description: event.target.value })} value={form.description} /></label>
                <label className="text-sm">Agent<Common.SearchableSelect aria-label="Campaign agent" className="mt-1" error={campaignOptionsError} loading={campaignOptionsLoading} options={agents.filter((agent) => ['outbound', 'both'].includes(agent.call_direction) && agent.status === 'active').map((agent) => ({ value: agent.id, label: agent.name }))} onValueChange={(value) => setForm({ ...form, agent_id: value })} placeholder="Choose agent" required value={form.agent_id}/></label>
                <label className="text-sm">Outbound number<Common.SearchableSelect aria-label="Outbound number" className="mt-1" error={campaignOptionsError} loading={campaignOptionsLoading} options={phones.map((phone) => ({ value: phone.id, label: `${phone.label ? `${phone.label} · ` : ''}${phone.phone_e164}` }))} onValueChange={(value) => setForm({ ...form, outbound_number_id: value })} placeholder="Choose number" required value={form.outbound_number_id}/></label>
                <div className="cf-dialog__actions sm:col-span-2"><button className={Common.secondaryButton} onClick={() => setCreate(false)} type="button">Cancel</button><button className={Common.buttonClass} disabled={busy}>Create campaign</button></div>
            </form></Common.AccessibleDialog>
            <Common.ErrorText error={error} />
            <Common.DataTable busy={busy} empty={!campaigns.length} headings={[<Common.SortButton column="name" label="Campaign" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>, 'Organization', <Common.SortButton column="status" label="Status" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>, <Common.SortButton column="contact_count" label="Contacts" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>, 'Actions']}>
                <>{campaigns.map((campaign) => <tr key={campaign.id}><td>{campaign.name}</td><td>{campaign.organization?.name ?? 'My organization'}</td><td><Common.StatusBadge value={campaign.status}/></td><td>{campaign.contact_count}</td><td><div className="flex flex-wrap gap-1"><button aria-label={`View ${campaign.name}`} className="cf-icon-action" onClick={() => open(campaign)} title="View details" type="button"><Common.Icon name="view" size={16}/></button>{(admin || canManageOrganizationCampaigns ? campaignActions(campaign) : []).map((verb) => <CampaignActionButton campaign={campaign} compact key={verb} onSelect={(action) => setPendingAction({ campaign, verb: action })} verb={verb}/>)}</div></td></tr>)}</> 
            </Common.DataTable>
            <Common.Pager page={page} lastPage={lastPage} perPage={perPage} setPage={(pageNo) => void load(pageNo)} setPerPage={(size) => { setPerPage(size); setPage(1); }}/>
        </>}
        <Common.ConfirmationDialog description={pendingAction?.verb === 'stop' ? `Stop campaign ${pendingAction.campaign.name}? Pending contacts will be cancelled.` : `Confirm ${pendingAction?.verb} for campaign ${pendingAction?.campaign.name}?`} danger={pendingAction?.verb === 'stop'} onCancel={() => setPendingAction(null)} onConfirm={() => { if (pendingAction) void action(pendingAction.campaign, pendingAction.verb); setPendingAction(null); }} open={Boolean(pendingAction)} title={`Confirm ${pendingAction?.verb ?? 'campaign action'}`} confirmLabel={pendingAction?.verb ?? 'Confirm'} busy={busy}/>
        <Common.ConfirmationDialog description={`Create ${form.name || 'this campaign'} with the selected agent and outbound number?`} onCancel={() => setConfirmCreate(false)} onConfirm={() => { setConfirmCreate(false); void save({ preventDefault: () => undefined } as React.FormEvent); }} open={confirmCreate} title="Confirm campaign creation" confirmLabel="Create campaign" busy={busy}/>
    </>;
}

type CampaignAction = 'start' | 'pause' | 'resume' | 'stop';

function CampaignActionButton({ campaign, verb, onSelect, disabled = false, compact = false, title }: { campaign: Campaign; verb: CampaignAction; onSelect: (verb: CampaignAction) => void; disabled?: boolean; compact?: boolean; title?: string }) {
    const icon: Record<CampaignAction, IconName> = { start: 'play', pause: 'pause', resume: 'play', stop: 'stop' };
    const label = verb.charAt(0).toUpperCase() + verb.slice(1);

    return <button aria-label={`${label} campaign ${campaign.name}`} className={`cf-button cf-button--secondary cf-campaign-action ${compact ? 'cf-campaign-action--compact' : ''} ${verb === 'stop' ? 'cf-campaign-stop' : ''}`} disabled={disabled} onClick={() => onSelect(verb)} title={title ?? `${label} campaign`} type="button"><Common.Icon name={icon[verb]} size={15}/><span>{label}</span></button>;
}

export function campaignActions(campaign: Campaign): CampaignAction[] { if (campaign.status === 'draft') return ['start']; if (campaign.status === 'queued' || campaign.status === 'running') return ['pause', 'stop']; if (campaign.status === 'paused') return ['resume', 'stop']; return []; }
