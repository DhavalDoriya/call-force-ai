import * as React from 'react';
import * as Common from '../../workspace/components';
import { auditApi } from './api';
import type { AuditLogEntry } from '../../types/business';
import { useRequestSequence } from '../../shared/useRequestSequence';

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
    const requests = useRequestSequence();
    const load = React.useCallback(async (pageNumber = 1) => {
        const requestId = requests.begin();
        setBusy(true);
        setError('');
        try {
            const result = await auditApi.list({ action, entity_type: entityType, actor, from, to, page: pageNumber, per_page: perPage, sort_by: sortBy, sort_dir: sortDirection });
            if (!requests.isCurrent(requestId)) return;
            setEntries(result.data);
            setPage(result.meta.current_page);
            setLastPage(result.meta.last_page);
        } catch (reason) {
            if (requests.isCurrent(requestId)) setError(Common.message(reason));
        } finally {
            if (requests.isCurrent(requestId)) setBusy(false);
        }
    }, [action, entityType, actor, from, to, perPage, sortBy, sortDirection, requests]);
    React.useEffect(() => { void load(); }, [load]);
    const auditFields = selectedEntry
        ? [...new Set([...Object.keys(selectedEntry.old_values ?? {}), ...Object.keys(selectedEntry.new_values ?? {})])]
        : [];
    const changedFieldCount = selectedEntry
        ? auditFields.filter((field) => JSON.stringify(selectedEntry.old_values?.[field]) !== JSON.stringify(selectedEntry.new_values?.[field])).length
        : 0;

    return <><Common.Heading icon="audit" title="Audit log" detail="Review administrative changes and the fields that changed." />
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

