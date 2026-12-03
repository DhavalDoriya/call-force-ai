import * as React from 'react';
import * as Common from '../../workspace/components';
import type { Agent, PaginatedResponse } from '../../types';
import { agentApi } from './api';
import { organizationApi } from '../organizations/api';
import type { SectionProps } from '../../workspace/types';
import { useRequestSequence } from '../../shared/useRequestSequence';

async function loadOrganizationOptions(search: string): Promise<Common.SearchableOption[]> {
    const response = await organizationApi.list({ search, per_page: 100, sort_by: 'name', sort_dir: 'asc' });
    return response.data.map((organization) => ({ value: organization.id, label: organization.name }));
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
    const requests = useRequestSequence();

    const load = React.useCallback(async (pageNumber = 1, pageSize = perPage) => {
        const requestId = requests.begin();
        setBusy(true);
        setError('');
        try {
            const response = await agentApi.list({ organization_id: organizationId, status, call_direction: direction, call_type: type, search, page: pageNumber, per_page: pageSize, sort_by: sortBy, sort_dir: sortDirection });
            if (!requests.isCurrent(requestId)) return;
            setResult(response);
            setPage(response.meta?.current_page ?? pageNumber);
        } catch (reason) { if (requests.isCurrent(requestId)) setError(Common.message(reason)); }
        finally { if (requests.isCurrent(requestId)) setBusy(false); }
    }, [organizationId, status, direction, type, search, perPage, sortBy, sortDirection, requests]);
    React.useEffect(() => { void load(1); }, [organizationId, status, direction, type, search, perPage, sortBy, sortDirection]);

    const open = (agent?: Agent) => {
        setEditing(agent ?? null);
        setForm(agent ? { organization_id: agent.organization_id, code: agent.code, name: agent.name, phone_e164: agent.phone_e164 ?? '', voice_provider: agent.voice.provider ?? '', voice_id: agent.voice.id ?? '', voice_name: agent.voice.name ?? '', languages: agent.languages.join(', '), call_direction: agent.call_direction, call_type: agent.call_type, status: agent.status, caller_memory_enabled: agent.caller_memory_enabled, call_transfer_enabled: agent.call_transfer_enabled, transfer_phone_e164: agent.transfer_phone_e164 ?? '' } : { organization_id: '', code: '', name: '', phone_e164: '', voice_provider: 'demo', voice_id: '', voice_name: '', languages: 'en', call_direction: 'outbound', call_type: 'web', status: 'active', caller_memory_enabled: false, call_transfer_enabled: false, transfer_phone_e164: '' });
        setFormOpen(true);
    };
    const save = async () => {
        setBusy(true);
        try {
            await agentApi.save({ ...form, languages: String(form.languages).split(',').map((language) => language.trim()).filter(Boolean) }, editing?.id);
            notify(editing ? 'Agent updated.' : 'Agent created.');
            setFormOpen(false);
            await load(1);
        } catch (reason) { notify(Common.message(reason), true); }
        finally { setBusy(false); }
    };
    const sort = (column: string) => { setSortDirection(sortBy === column && sortDirection === 'asc' ? 'desc' : 'asc'); setSortBy(column); };
    const fields = [['code', 'Code'], ['name', 'Name'], ['phone_e164', 'Phone E.164'], ['voice_provider', 'Voice provider'], ['voice_id', 'Voice ID'], ['voice_name', 'Voice name'], ['languages', 'Languages (comma separated)'], ['transfer_phone_e164', 'Transfer phone']];

    return <>
        <Common.Heading icon="agents" action={canManage && <button className={Common.buttonClass} onClick={() => open()} type="button"><Common.Icon name="plus" size={16}/>Add agent</button>} detail="Filter and manage voice agent configurations." title="Agents"/>
        <div className="cf-filter-row"><input aria-label="Search agents" className={Common.inputClass} onChange={(event) => setSearch(event.target.value)} placeholder="Search agents…" value={search}/><Common.AsyncSelect aria-label="Organization filter" clearable loadOptions={loadOrganizationOptions} onValueChange={setOrganizationId} placeholder="All organizations" value={organizationId}/><Common.Select aria-label="Status filter" className={Common.inputClass} onValueChange={(value) => setStatus(value)} value={status}><option value="">All statuses</option>{['active', 'inactive', 'draft'].map((value) => <option key={value}>{value}</option>)}</Common.Select><Common.Select aria-label="Direction filter" className={Common.inputClass} onValueChange={(value) => setDirection(value)} value={direction}><option value="">All directions</option>{['inbound', 'outbound', 'both'].map((value) => <option key={value}>{value}</option>)}</Common.Select><Common.Select aria-label="Call type filter" className={Common.inputClass} onValueChange={(value) => setType(value)} value={type}><option value="">All call types</option><option>sip</option><option>web</option></Common.Select></div>
        <Common.ErrorText error={error}/>
        <Common.DataTable busy={busy} empty={!result?.data.length} headings={[
            <Common.SortButton column="name" label="Name" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>,
            <Common.SortButton column="code" label="Code" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>, 'Organization',
            <Common.SortButton column="call_direction" label="Direction" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>,
            <Common.SortButton column="call_type" label="Type" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>,
            <Common.SortButton column="status" label="Status" onSort={sort} sortBy={sortBy} sortDirection={sortDirection}/>, 'Actions',
        ]}>
            <>{result?.data.map((agent) => <tr key={agent.id}><td>{agent.name}</td><td>{agent.code}</td><td>{agent.organization?.name}</td><td>{agent.call_direction}</td><td>{agent.call_type}</td><td><Common.StatusBadge value={agent.status}/></td><td>{canManage && <><button aria-label={`Edit ${agent.name}`} className="cf-icon-action" onClick={() => open(agent)} title="Edit agent" type="button"><Common.Icon name="edit" size={16}/></button><Common.ConfirmActionButton ariaLabel={`Delete ${agent.name}`} description={`Delete ${agent.name}? Its history will remain available.`} danger icon="delete" onConfirm={() => void agentApi.remove(agent.id).then(() => { notify('Agent deleted.'); return load(); }).catch((reason) => notify(Common.message(reason), true))} title="Delete agent"/></>}</td></tr>)}</>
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
