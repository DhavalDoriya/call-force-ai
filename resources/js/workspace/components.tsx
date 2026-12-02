import * as React from 'react';
import { Fragment } from 'react';
import { DayPicker, type DateRange } from '@daypicker/react';
import type { IconName } from './types';

export const inputClass = 'cf-input';
export const buttonClass = 'cf-button cf-button--primary';
export const secondaryButton = 'cf-button cf-button--secondary';

const iconPaths: Record<IconName, string[]> = {
    overview: ['M3 3h8v8H3z', 'M13 3h8v5h-8z', 'M13 10h8v11h-8z', 'M3 13h8v8H3z'],
    organizations: ['M3 21h18', 'M5 21V5l7-2v18', 'M19 21V9l-7-2', 'M8 7h1', 'M8 11h1', 'M8 15h1', 'M15 12h1', 'M15 16h1'],
    agents: ['M12 3v3', 'M8 5v6', 'M16 5v6', 'M4 8v3a8 8 0 0 0 16 0V8', 'M12 19v2', 'M8 21h8'],
    packages: ['m12 3 9 5-9 5-9-5 9-5Z', 'm3 8 9 5 9-5', 'M3 8v9l9 5 9-5V8', 'M12 13v9'],
    payments: ['M3 5h18v14H3z', 'M3 9h18', 'M7 15h4'],
    gateway: ['M4 21v-7', 'M4 10V3', 'M12 21v-9', 'M12 8V3', 'M20 21v-5', 'M20 12V3', 'M2 14h4', 'M10 8h4', 'M18 16h4'],
    finance: ['M3 3v18h18', 'm7 14 4-4 4 3 6-7'],
    campaigns: ['M22 2 11 13', 'M22 2 15 22l-4-9-9-4 20-7Z'],
    wallet: ['M3 6.5A2.5 2.5 0 0 1 5.5 4H21v16H5.5A2.5 2.5 0 0 1 3 17.5z', 'M3 7h18', 'M16 13h2'],
    audit: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M8 13h8', 'M8 17h8'],
    logout: ['M10 17l5-5-5-5', 'M15 12H3', 'M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6'],
    close: ['m18 6-12 12', 'm6 6 12 12'],
    previous: ['m15 18-6-6 6-6'],
    next: ['m9 18 6-6-6-6'],
    alert: ['M12 9v4', 'M12 17h.01', 'M10.3 3.9 1.8 18.2A2 2 0 0 0 3.5 21h17a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z'],
    check: ['m5 12 4 4L19 6'],
    view: ['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z'],
    edit: ['M12 20h9', 'M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z'],
    delete: ['M3 6h18', 'M8 6V4h8v2', 'm19 6-1 14H6L5 6', 'M10 11v5', 'M14 11v5'],
    export: ['M12 3v12', 'm7 10 5 5 5-5', 'M5 21h14'],
    sort: ['M8 7h12', 'M8 12h9', 'M8 17h6', 'm3 7 2-2 2 2', 'M5 5v14'],
    calendar: ['M8 2v4', 'M16 2v4', 'M3 10h18', 'M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z'],
    plus: ['M12 5v14', 'M5 12h14'],
    filter: ['M4 6h16', 'M7 12h10', 'M10 18h4'],
};

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
    return <svg aria-hidden="true" className="cf-icon" fill="none" height={size} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24" width={size}>{iconPaths[name].map((path) => <path d={path} key={path}/>)}</svg>;
}

export function Heading({ title, detail, action }: { title: string; detail?: string; action?: React.ReactNode }) {
    return <div className="cf-page-heading"><div><h2>{title}</h2>{detail && <p>{detail}</p>}</div>{action && <div className="cf-page-heading__actions">{action}</div>}</div>;
}

export function AccessibleDialog({ open, onClose, title, description, className = '', children }: { open: boolean; onClose: () => void; title: string; description?: string; className?: string; children: React.ReactNode }) {
    const dialogRef = React.useRef<HTMLDialogElement>(null);
    const titleId = React.useId();
    const descriptionId = React.useId();

    React.useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
        return () => { if (dialog.open) dialog.close(); };
    }, [open]);

    if (!open) return null;

    return <dialog aria-describedby={description ? descriptionId : undefined} aria-labelledby={titleId} className={`cf-dialog ${className}`} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} ref={dialogRef}>
        <div className="cf-dialog__content">
            <header className="cf-dialog__header"><div><h2 id={titleId}>{title}</h2>{description && <p className="cf-dialog__description" id={descriptionId}>{description}</p>}</div><button aria-label={`Close ${title}`} className="cf-icon-button" onClick={onClose} type="button"><Icon name="close"/></button></header>
            <div className="cf-dialog__body">{children}</div>
        </div>
    </dialog>;
}

export function ConfirmationDialog({ open, onCancel, onConfirm, title, description, confirmLabel = 'Confirm', danger = false, busy = false }: { open: boolean; onCancel: () => void; onConfirm: () => void; title: string; description: string; confirmLabel?: string; danger?: boolean; busy?: boolean }) {
    return <AccessibleDialog description={description} onClose={onCancel} open={open} title={title}>
        <p>{description}</p>
        <div className="cf-dialog__actions"><button className={secondaryButton} disabled={busy} onClick={onCancel} type="button">Cancel</button><button className={`cf-button ${danger ? 'cf-dialog__danger' : 'cf-button--primary'}`} disabled={busy} onClick={onConfirm} type="button">{busy ? 'Working…' : confirmLabel}</button></div>
    </AccessibleDialog>;
}

export function ConfirmingForm({ children, onConfirm, title, description, confirmLabel = 'Confirm and save', busy = false }: { children: React.ReactNode; onConfirm: () => void; title: string; description: string; confirmLabel?: string; busy?: boolean }) {
    const [open, setOpen] = React.useState(false);
    return <><form onSubmit={(event) => { event.preventDefault(); setOpen(true); }}>{children}</form><ConfirmationDialog busy={busy} confirmLabel={confirmLabel} description={description} onCancel={() => setOpen(false)} onConfirm={() => { setOpen(false); onConfirm(); }} open={open} title={title}/></>;
}

export function ConfirmActionButton({ children, className, title, description, confirmLabel = 'Confirm', danger = false, disabled = false, onConfirm, icon, ariaLabel }: { children?: React.ReactNode; className?: string; title: string; description: string; confirmLabel?: string; danger?: boolean; disabled?: boolean; onConfirm: () => void; icon?: IconName; ariaLabel?: string }) {
    const [open, setOpen] = React.useState(false);
    return <><button aria-label={ariaLabel} className={className ?? (danger ? 'cf-icon-action cf-icon-action--danger' : secondaryButton)} disabled={disabled} onClick={() => setOpen(true)} title={ariaLabel} type="button">{icon ? <Icon name={icon} size={16}/> : children}</button><ConfirmationDialog confirmLabel={confirmLabel} danger={danger} description={description} onCancel={() => setOpen(false)} onConfirm={() => { setOpen(false); onConfirm(); }} open={open} title={title}/></>;
}

export function StatusToggle({ label, active, disabled = false, onConfirm }: { label: string; active: boolean; disabled?: boolean; onConfirm: () => void }) {
    const [open, setOpen] = React.useState(false);
    const nextStatus = active ? 'inactive' : 'active';
    return <><button aria-checked={active} aria-label={`${label} status: ${active ? 'active' : 'inactive'}. Set ${nextStatus}.`} className={`cf-switch ${active ? 'is-active' : ''}`} disabled={disabled} onClick={() => setOpen(true)} role="switch" type="button"><span className="cf-switch__track"><span className="cf-switch__thumb"/></span><span>{active ? 'Active' : 'Inactive'}</span></button><ConfirmationDialog description={`${active ? 'Deactivate' : 'Activate'} ${label}?`} onCancel={() => setOpen(false)} onConfirm={() => { setOpen(false); onConfirm(); }} open={open} title={`${active ? 'Deactivate' : 'Activate'} organization`} confirmLabel={active ? 'Deactivate' : 'Activate'}/></>;
}

export function ExportDialogButton({ label = 'Export CSV', title, scope, filters, recordCount, disabled = false, onDownload }: { label?: string; title: string; scope: string; filters: Array<[string, string]>; recordCount?: number; disabled?: boolean; onDownload: () => void }) {
    const [open, setOpen] = React.useState(false);
    const activeFilters = filters.filter(([, value]) => value && value !== 'Any');
    return <><button className={secondaryButton} disabled={disabled} onClick={() => setOpen(true)} type="button"><Icon name="export" size={16}/>{label}</button><AccessibleDialog description="Review the export contents and filters before downloading." onClose={() => setOpen(false)} open={open} title={title}>
        <dl className="cf-export-summary"><dt>File format</dt><dd>CSV</dd><dt>Data</dt><dd>{scope}</dd>{recordCount !== undefined && <><dt>Matching records</dt><dd>{new Intl.NumberFormat().format(recordCount)}</dd></>}{activeFilters.length > 0 ? activeFilters.map(([key, value]) => <Fragment key={key}><dt>{key}</dt><dd>{value}</dd></Fragment>) : <><dt>Filters</dt><dd>None — all available records in this scope</dd></>}</dl>
        <div className="cf-dialog__actions"><button className={secondaryButton} onClick={() => setOpen(false)} type="button">Cancel</button><button className={buttonClass} onClick={() => { setOpen(false); onDownload(); }} type="button"><Icon name="export" size={16}/>Download CSV</button></div>
    </AccessibleDialog></>;
}

export function DateRangeFilter({ label, from, to, onChange }: { label: string; from: string; to: string; onChange: (from: string, to: string) => void }) {
    const [open, setOpen] = React.useState(false);
    const [range, setRange] = React.useState<DateRange | undefined>();
    const panelId = React.useId();
    const toDate = (value: string) => value ? new Date(`${value}T00:00:00`) : undefined;
    const dateValue = (date?: Date) => date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : '';
    const labelValue = from || to ? `${from || 'Start'} – ${to || 'End'}` : 'Any date';
    const preset = (type: 'week' | 'month' | 'this_month') => {
        const end = new Date();
        const start = new Date(end);
        if (type === 'week') start.setDate(start.getDate() - 6);
        if (type === 'month') start.setDate(start.getDate() - 29);
        if (type === 'this_month') start.setDate(1);
        setRange({ from: start, to: end });
    };
    return <div className="cf-date-filter"><span className="text-xs font-semibold text-slate-600">{label}</span><button aria-controls={panelId} aria-expanded={open} className="cf-date-filter__summary" onClick={() => { setRange({ from: toDate(from), to: toDate(to) }); setOpen(!open); }} type="button"><span>{labelValue}</span><Icon name="calendar" size={16}/></button>{open && <div className="cf-date-filter__panel" id={panelId} onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }} role="dialog" aria-label={`${label} date range`}><div className="cf-date-filter__presets"><button onClick={() => preset('week')} type="button">Last 7 days</button><button onClick={() => preset('month')} type="button">Last 30 days</button><button onClick={() => preset('this_month')} type="button">This month</button></div><DayPicker mode="range" resetOnSelect onSelect={setRange} selected={range}/><div className="cf-date-filter__footer"><button className={secondaryButton} onClick={() => { setRange(undefined); onChange('', ''); setOpen(false); }} type="button">Clear</button><button className={buttonClass} onClick={() => { onChange(dateValue(range?.from), dateValue(range?.to)); setOpen(false); }} type="button">Apply range</button></div></div>}</div>;
}

export function SortButton({ label, column, sortBy, sortDirection, onSort }: { label: string; column: string; sortBy: string; sortDirection: 'asc' | 'desc'; onSort: (column: string) => void }) {
    const active = sortBy === column;
    const ariaSort = active ? (sortDirection === 'asc' ? 'ascending' : 'descending') : 'none';
    return <button aria-label={`Sort by ${label}${active ? `, currently ${sortDirection === 'asc' ? 'ascending' : 'descending'}` : ''}`} aria-sort={ariaSort} className="cf-sort-button" onClick={() => onSort(column)} type="button"><span>{label}</span><span aria-hidden="true" className="cf-sort-button__icon"><Icon name="sort" size={14}/></span></button>;
}

export function ErrorText({ error }: { error: string }) {
    return error ? <p className="cf-error" role="alert"><Icon name="alert" size={17}/><span>{error}</span></p> : null;
}

export function Loading({ busy, empty }: { busy: boolean; empty: boolean }) {
    if (busy) return <p className="cf-empty-state" role="status"><span className="cf-spinner"/>Loading records…</p>;
    if (empty) return <p className="cf-empty-state">No records match these filters.</p>;
    return null;
}

export function Pager({ page, lastPage, perPage = 10, setPage, setPerPage }: { page: number; lastPage: number; perPage?: number; setPage: (page: number) => void; setPerPage?: (perPage: number) => void }) {
    return <div className="cf-pager"><span>Page <strong>{page}</strong> of {Math.max(1, lastPage)}</span>{setPerPage && <label className="cf-pager__size">Rows per page<select aria-label="Rows per page" className="cf-input" onChange={(event) => setPerPage(Number(event.target.value))} value={perPage}>{[10, 25, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}</select></label>}<div><button aria-label="Previous page" className="cf-page-control" disabled={page <= 1} onClick={() => setPage(page - 1)} type="button"><Icon name="previous"/></button><button aria-label="Next page" className="cf-page-control" disabled={page >= lastPage} onClick={() => setPage(page + 1)} type="button"><Icon name="next"/></button></div></div>;
}

export function message(reason: unknown): string { return reason instanceof Error ? reason.message : 'The request could not be completed.'; }

export function money(minor: number, currency = 'INR'): string { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(minor / 100); }

export function auditValue(value: unknown): string {
    if (value === null || value === undefined || value === '') return '—';
    if (typeof value === 'object') return JSON.stringify(value, null, 2);
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    return String(value);
}

export function StatusBadge({ value }: { value: string }) {
    const normalized = value.toLowerCase().replaceAll('_', ' ');
    const tone = ['active', 'paid', 'completed', 'ended', 'enabled'].includes(normalized)
        ? 'positive'
        : ['failed', 'suspended', 'stopped', 'declined', 'inactive', 'cancelled'].includes(normalized)
            ? 'negative'
            : 'neutral';
    return <span className={`cf-status cf-status--${tone}`}>{normalized}</span>;
}

export function DataTable({ headings, busy, empty, children }: { headings: React.ReactNode[]; busy: boolean; empty: boolean; children: React.ReactNode }) {
    return <div className="cf-table-wrap"><table className="cf-table text-sm"><thead><tr>{headings.map((heading, index) => <th key={index}>{heading}</th>)}</tr></thead><tbody>{children}</tbody></table><Loading busy={busy} empty={!busy && empty}/></div>;
}
