import * as React from 'react';
import { DayPicker, type DateRange } from '@daypicker/react';
import * as RadixPopover from '@radix-ui/react-popover';
import { Icon } from './icons';
import { Select } from './form-controls';
import { buttonClass, secondaryButton } from './styles';

export function DateRangePicker({ label, from, to, onChange, minDate, maxDate, disabledDates = [], dateFormat = 'DD/MM/YYYY' }: { label: string; from: string; to: string; onChange: (from: string, to: string) => void; minDate?: Date; maxDate?: Date; disabledDates?: Date[]; dateFormat?: 'DD/MM/YYYY' | 'YYYY-MM-DD' }) {
    const [open, setOpen] = React.useState(false);
    const [range, setRange] = React.useState<DateRange | undefined>();
    const [month, setMonth] = React.useState(() => new Date());
    const panelId = React.useId();
    const toDate = (value: string) => {
        if (!value) return undefined;
        const [year, month, day] = value.split('-').map(Number);
        return new Date(year, month - 1, day);
    };
    const dateValue = (date?: Date) => date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : '';
    const formatValue = (value: string) => {
        if (!value) return '';
        const [year, month, day] = value.split('-');
        return dateFormat === 'DD/MM/YYYY' ? `${day}/${month}/${year}` : value;
    };
    const labelValue = from || to ? `${formatValue(from) || 'Start'} – ${formatValue(to) || 'End'}` : 'Any date';
    const disabledMatchers = [...(minDate ? [{ before: minDate }] : []), ...(maxDate ? [{ after: maxDate }] : []), ...disabledDates];
    const preset = (type: 'week' | 'month' | 'this_month') => {
        const end = new Date();
        end.setHours(0, 0, 0, 0);
        const start = new Date(end);
        if (type === 'week') start.setDate(start.getDate() - 6);
        if (type === 'month') start.setDate(start.getDate() - 29);
        if (type === 'this_month') start.setDate(1);
        setRange({ from: start, to: end });
        setMonth(end);
    };
    const changeYear = (amount: number): void => setMonth((current) => new Date(current.getFullYear() + amount, current.getMonth(), 1));
    return <div className="cf-date-filter"><span className="cf-date-filter__label">{label}</span><RadixPopover.Root onOpenChange={(nextOpen) => { if (nextOpen) { const start = toDate(from); setRange({ from: start, to: toDate(to) }); setMonth(start ?? new Date()); } setOpen(nextOpen); }} open={open}>
        <RadixPopover.Trigger aria-controls={panelId} aria-expanded={open} aria-label={`${label}: ${labelValue}`} className="cf-date-filter__summary" type="button"><span>{labelValue}</span><Icon name="calendar" size={16}/></RadixPopover.Trigger>
        <RadixPopover.Portal><RadixPopover.Content align="start" aria-label={`${label} date range`} className="cf-date-filter__panel" collisionPadding={8} id={panelId} onEscapeKeyDown={() => setOpen(false)} sideOffset={6}>
            <div className="cf-date-filter__presets"><button onClick={() => preset('week')} type="button">Last 7 days</button><button onClick={() => preset('month')} type="button">Last 30 days</button><button onClick={() => preset('this_month')} type="button">This month</button></div>
            <div className="cf-date-filter__year"><button aria-label="Previous year" className="cf-date-filter__year-button" disabled={Boolean(minDate && month.getFullYear() <= minDate.getFullYear())} onClick={() => changeYear(-1)} type="button"><Icon name="previous" size={14}/></button><span>{month.getFullYear()}</span><button aria-label="Next year" className="cf-date-filter__year-button" disabled={Boolean(maxDate && month.getFullYear() >= maxDate.getFullYear())} onClick={() => changeYear(1)} type="button"><Icon name="next" size={14}/></button></div>
            <DayPicker captionLayout="label" disabled={disabledMatchers.length ? disabledMatchers : undefined} endMonth={maxDate} mode="range" month={month} onMonthChange={setMonth} onSelect={setRange} selected={range} startMonth={minDate}/>
            <div className="cf-date-filter__footer"><button className={secondaryButton} onClick={() => { setRange(undefined); onChange('', ''); setOpen(false); }} type="button">Clear</button><button className={buttonClass} disabled={!range?.from} onClick={() => { onChange(dateValue(range?.from), dateValue(range?.to)); setOpen(false); }} type="button">Apply range</button></div>
        </RadixPopover.Content></RadixPopover.Portal>
    </RadixPopover.Root></div>;
}

export const DateRangeFilter = DateRangePicker;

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
    if (empty) return <p className="cf-empty-state"><Icon name="filter" size={16}/>No records match these filters.</p>;
    return null;
}

export function Pager({ page, lastPage, perPage = 10, setPage, setPerPage }: { page: number; lastPage: number; perPage?: number; setPage: (page: number) => void; setPerPage?: (perPage: number) => void }) {
    return <div className="cf-pager"><span>Page <strong>{page}</strong> of {Math.max(1, lastPage)}</span>{setPerPage && <label className="cf-pager__size">Rows per page<Select aria-label="Rows per page" className="cf-input" onValueChange={(value) => setPerPage(Number(value))} value={perPage}>{[10, 25, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}</Select></label>}<div><button aria-label="Previous page" className="cf-page-control" disabled={page <= 1} onClick={() => setPage(page - 1)} type="button"><Icon name="previous"/></button><button aria-label="Next page" className="cf-page-control" disabled={page >= lastPage} onClick={() => setPage(page + 1)} type="button"><Icon name="next"/></button></div></div>;
}

export function StatusBadge({ value }: { value: string }) {
    const normalized = value.toLowerCase().replaceAll('_', ' ');
    const tone = ['active', 'paid', 'completed', 'ended', 'enabled', 'success', 'approved'].includes(normalized)
        ? 'positive'
        : ['failed', 'rejected', 'overdue', 'declined', 'error'].includes(normalized)
            ? 'negative'
            : ['pending', 'processing', 'warning', 'suspended', 'paused'].includes(normalized)
                ? 'warning'
                : ['information', 'info', 'scheduled', 'in progress', 'running', 'queued'].includes(normalized)
                    ? 'info'
                    : 'neutral';

    return <span className={`cf-status cf-status--${tone}`}>{normalized}</span>;
}

export function DataTable({ headings, busy, empty, children }: { headings: React.ReactNode[]; busy: boolean; empty: boolean; children: React.ReactNode }) {
    return <div className="cf-table-wrap"><table className="cf-table text-sm"><thead><tr>{headings.map((heading, index) => <th key={index}>{heading}</th>)}</tr></thead><tbody>{children}</tbody></table><Loading busy={busy} empty={!busy && empty}/></div>;
}

