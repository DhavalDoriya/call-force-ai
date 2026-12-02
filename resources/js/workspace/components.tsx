import * as React from 'react';
import { Fragment } from 'react';
import { DayPicker, type DateRange } from '@daypicker/react';
import * as RadixPopover from '@radix-ui/react-popover';
import * as RadixSelect from '@radix-ui/react-select';
import {
    ArrowUpDown,
    Bot,
    Building2,
    CalendarDays,
    ChevronDown,
    ChevronRight,
    ChartNoAxesCombined,
    Check,
    ChevronLeft,
    ClipboardList,
    Clock,
    CreditCard,
    Download,
    Eye,
    LayoutDashboard,
    ListFilter,
    LogOut,
    LoaderCircle,
    Pause,
    Package,
    Pencil,
    Phone,
    PhoneCall,
    PhoneMissed,
    PhoneOff,
    Play,
    Plus,
    Radio,
    Send,
    SlidersHorizontal,
    CircleStop,
    Trash2,
    TriangleAlert,
    Wallet,
    UsersRound,
    X,
    type LucideIcon,
} from 'lucide-react';
import type { IconName } from './types';

export const inputClass = 'cf-input';
export const buttonClass = 'cf-button cf-button--primary';
export const secondaryButton = 'cf-button cf-button--secondary';

const icons: Record<IconName, LucideIcon> = {
    overview: LayoutDashboard,
    organizations: Building2,
    agents: Bot,
    packages: Package,
    payments: CreditCard,
    gateway: SlidersHorizontal,
    finance: ChartNoAxesCombined,
    campaigns: Send,
    wallet: Wallet,
    audit: ClipboardList,
    logout: LogOut,
    close: X,
    previous: ChevronLeft,
    next: ChevronRight,
    chevronRight: ChevronRight,
    alert: TriangleAlert,
    check: Check,
    view: Eye,
    edit: Pencil,
    delete: Trash2,
    export: Download,
    sort: ArrowUpDown,
    calendar: CalendarDays,
    plus: Plus,
    filter: ListFilter,
    phone: Phone,
    phoneCall: PhoneCall,
    loader: LoaderCircle,
    queue: Radio,
    pause: Pause,
    play: Play,
    stop: CircleStop,
    users: UsersRound,
    clock: Clock,
    declined: PhoneOff,
    unanswered: PhoneMissed,
};

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
    const IconComponent = icons[name];
    return <IconComponent aria-hidden="true" className="cf-icon" size={size} strokeWidth={1.7}/>;
}

export function ToggleSwitch({ checked, label, onChange, className = '' }: { checked: boolean; label: string; onChange: (checked: boolean) => void; className?: string }) {
    return <label className={`cf-uiverse-switch ${className}`}>
        <input aria-checked={checked} checked={checked} onChange={(event) => onChange(event.target.checked)} role="switch" type="checkbox"/>
        <span aria-hidden="true" className="cf-uiverse-switch__slider"/>
        <span className="cf-uiverse-switch__label">{label}</span>
    </label>;
}

const emptyOptionValue = '__call_force_empty_option__';

type NativeOptionProps = React.OptionHTMLAttributes<HTMLOptionElement> & { children?: React.ReactNode };

function optionLabel(children: React.ReactNode): string {
    return React.Children.toArray(children).map((child) => typeof child === 'string' || typeof child === 'number' ? String(child) : '').join('').trim();
}

function selectItems(children: React.ReactNode): React.ReactNode[] {
    return React.Children.toArray(children).flatMap((child) => {
        if (!React.isValidElement(child)) return [];
        if (child.type === 'option') {
            const props = child.props as NativeOptionProps;
            const label = optionLabel(props.children);
            const value = props.value === undefined ? label : String(props.value);

            return [<RadixSelect.Item className="cf-select-item" disabled={props.disabled} key={child.key ?? value} value={value === '' ? emptyOptionValue : value}><RadixSelect.ItemText>{props.children}</RadixSelect.ItemText><RadixSelect.ItemIndicator className="cf-select-item__check"><Check aria-hidden="true" size={14}/></RadixSelect.ItemIndicator></RadixSelect.Item>];
        }
        if (child.type === 'optgroup') {
            const props = child.props as React.OptgroupHTMLAttributes<HTMLOptGroupElement> & { children?: React.ReactNode };
            return [<RadixSelect.Group key={child.key}><RadixSelect.Label className="cf-select-label">{props.label}</RadixSelect.Label>{selectItems(props.children)}</RadixSelect.Group>];
        }
        return [];
    });
}

export function Select({ children, value, onValueChange, className = '', placeholder, disabled = false, required = false, name, id, 'aria-label': ariaLabel }: {
    children: React.ReactNode;
    value: string | number;
    onValueChange: (value: string) => void;
    className?: string;
    placeholder?: string;
    disabled?: boolean;
    required?: boolean;
    name?: string;
    id?: string;
    'aria-label'?: string;
}) {
    const [portalContainer, setPortalContainer] = React.useState<HTMLElement>();
    const triggerRef = React.useRef<HTMLButtonElement>(null);
    const options = React.Children.toArray(children);
    const emptyOption = options.find((child) => React.isValidElement(child) && child.type === 'option' && (child.props as NativeOptionProps).value === '');
    const emptyLabel = emptyOption && React.isValidElement(emptyOption) ? optionLabel((emptyOption.props as NativeOptionProps).children) : undefined;

    return <RadixSelect.Root disabled={disabled} name={name} onOpenChange={(nextOpen) => { if (nextOpen) setPortalContainer(triggerRef.current?.closest('dialog') ?? document.body); }} onValueChange={(nextValue) => onValueChange(nextValue === emptyOptionValue ? '' : nextValue)} required={required} value={String(value) === '' ? undefined : String(value)}>
        <RadixSelect.Trigger aria-label={ariaLabel} className={`cf-input cf-select-trigger ${className}`} id={id} ref={triggerRef}>
            <RadixSelect.Value placeholder={placeholder ?? emptyLabel ?? 'Select an option'}/><RadixSelect.Icon aria-hidden="true" className="cf-select-trigger__icon"><ChevronDown size={16}/></RadixSelect.Icon>
        </RadixSelect.Trigger>
        <RadixSelect.Portal container={portalContainer}>
            <RadixSelect.Content className="cf-select-content" position="popper" sideOffset={4}>
                <RadixSelect.ScrollUpButton aria-label="Scroll options up" className="cf-select-scroll"><ChevronDown size={14}/></RadixSelect.ScrollUpButton>
                <RadixSelect.Viewport className="cf-select-viewport">{selectItems(children)}</RadixSelect.Viewport>
                <RadixSelect.ScrollDownButton aria-label="Scroll options down" className="cf-select-scroll"><ChevronDown size={14}/></RadixSelect.ScrollDownButton>
            </RadixSelect.Content>
        </RadixSelect.Portal>
    </RadixSelect.Root>;
}

export type SearchableOption = { value: string; label: string; disabled?: boolean };

export function SearchableSelect({ options, value, onValueChange, onSearchChange, filterLocally = true, placeholder = 'Select an option', searchPlaceholder = 'Search options…', disabled = false, loading = false, error, noOptionsText = 'No matching options.', clearable = false, required = false, name, className = '', selectedOption, 'aria-label': ariaLabel }: {
    options: SearchableOption[];
    value: string;
    onValueChange: (value: string) => void;
    onSearchChange?: (query: string) => void;
    filterLocally?: boolean;
    placeholder?: string;
    searchPlaceholder?: string;
    disabled?: boolean;
    loading?: boolean;
    error?: string;
    noOptionsText?: string;
    clearable?: boolean;
    required?: boolean;
    name?: string;
    className?: string;
    selectedOption?: SearchableOption;
    'aria-label'?: string;
}) {
    const [open, setOpen] = React.useState(false);
    const [query, setQuery] = React.useState('');
    const [activeIndex, setActiveIndex] = React.useState(0);
    const searchRef = React.useRef<HTMLInputElement>(null);
    const triggerRef = React.useRef<HTMLButtonElement>(null);
    const [portalContainer, setPortalContainer] = React.useState<HTMLElement>();
    const popoverId = React.useId();
    const availableOptions = selectedOption && !options.some((option) => option.value === selectedOption.value) ? [selectedOption, ...options] : options;
    const filtered = filterLocally ? availableOptions.filter((option) => option.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) : availableOptions;
    const selected = availableOptions.find((option) => option.value === value);

    React.useEffect(() => { setActiveIndex(0); onSearchChange?.(query); }, [query, onSearchChange]);
    const close = (): void => { setOpen(false); setQuery(''); };
    const choose = (option: SearchableOption): void => {
        if (option.disabled) return;
        onValueChange(option.value);
        close();
    };
    const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
        if (event.key === 'ArrowDown') { event.preventDefault(); setActiveIndex((index) => Math.min(index + 1, filtered.length - 1)); }
        if (event.key === 'ArrowUp') { event.preventDefault(); setActiveIndex((index) => Math.max(index - 1, 0)); }
        if (event.key === 'Enter' && filtered[activeIndex]) { event.preventDefault(); choose(filtered[activeIndex]); }
        if (event.key === 'Escape') { event.preventDefault(); close(); }
    };

    return <div className="cf-search-select">
        {required && <input aria-hidden="true" className="cf-search-select__form-value" disabled={disabled} onChange={() => undefined} onInvalid={(event) => { event.preventDefault(); triggerRef.current?.focus(); }} required tabIndex={-1} value={value}/>}
        {name && <input className="cf-search-select__form-value" disabled={disabled} name={name} readOnly tabIndex={-1} value={value}/>}
        <RadixPopover.Root onOpenChange={(nextOpen) => { if (nextOpen) setPortalContainer(triggerRef.current?.closest('dialog') ?? document.body); setOpen(nextOpen); if (!nextOpen) setQuery(''); }} open={open}>
            <RadixPopover.Trigger asChild><button aria-controls={popoverId} aria-expanded={open} aria-haspopup="listbox" aria-label={ariaLabel} aria-required={required} className={`cf-input cf-select-trigger cf-search-select__trigger ${className}`} disabled={disabled} ref={triggerRef} role="combobox" type="button"><span className={selected ? '' : 'cf-search-select__placeholder'}>{selected?.label ?? placeholder}</span><ChevronDown aria-hidden="true" className="cf-select-trigger__icon" size={16}/></button></RadixPopover.Trigger>
            <RadixPopover.Portal container={portalContainer}>
                <RadixPopover.Content align="start" className="cf-search-select__content" onOpenAutoFocus={(event) => { event.preventDefault(); searchRef.current?.focus(); }} sideOffset={4}>
                    <input aria-activedescendant={filtered[activeIndex] ? `${popoverId}-option-${activeIndex}` : undefined} aria-controls={popoverId} aria-label={searchPlaceholder} autoComplete="off" className="cf-search-select__search" onChange={(event) => setQuery(event.target.value)} onKeyDown={handleSearchKeyDown} placeholder={searchPlaceholder} ref={searchRef} role="searchbox" value={query}/>
                    <div aria-label={ariaLabel ?? 'Options'} className="cf-search-select__options" id={popoverId} role="listbox">
                        {loading ? <p className="cf-search-select__message" role="status">Loading options…</p> : error ? <p className="cf-search-select__message is-error" role="alert">{error}</p> : filtered.length ? filtered.map((option, index) => <button aria-selected={option.value === value} className={`cf-search-select__option ${index === activeIndex ? 'is-active' : ''}`} disabled={option.disabled} id={`${popoverId}-option-${index}`} key={option.value} onClick={() => choose(option)} onMouseMove={() => setActiveIndex(index)} role="option" type="button">{option.label}{option.value === value && <Check aria-hidden="true" size={14}/>}</button>) : <p className="cf-search-select__message">{noOptionsText}</p>}
                    </div>
                </RadixPopover.Content>
            </RadixPopover.Portal>
        </RadixPopover.Root>
        {clearable && value && <button aria-label="Clear selection" className="cf-search-select__clear" disabled={disabled} onClick={() => onValueChange('')} type="button"><X size={14}/></button>}
    </div>;
}

export function AsyncSelect({ loadOptions, debounceMs = 250, ...props }: Omit<React.ComponentProps<typeof SearchableSelect>, 'options' | 'loading' | 'error' | 'onSearchChange' | 'filterLocally'> & {
    loadOptions: (query: string) => Promise<SearchableOption[]>;
    debounceMs?: number;
}) {
    const [query, setQuery] = React.useState('');
    const [options, setOptions] = React.useState<SearchableOption[]>([]);
    const [loading, setLoading] = React.useState(true);
    const [error, setError] = React.useState('');
    const requestId = React.useRef(0);
    const loadOptionsRef = React.useRef(loadOptions);
    loadOptionsRef.current = loadOptions;

    React.useEffect(() => {
        const request = ++requestId.current;
        const timer = window.setTimeout(() => {
            setLoading(true);
            setError('');
            void loadOptionsRef.current(query).then((results) => {
                if (request === requestId.current) setOptions(results);
            }).catch((reason: unknown) => {
                if (request === requestId.current) setError(reason instanceof Error ? reason.message : 'Options could not be loaded.');
            }).finally(() => {
                if (request === requestId.current) setLoading(false);
            });
        }, debounceMs);

        return () => {
            window.clearTimeout(timer);
            requestId.current += 1;
        };
    }, [query, debounceMs]);

    return <SearchableSelect {...props} error={error} filterLocally={false} loading={loading} onSearchChange={setQuery} options={options}/>;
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
        if (open && !dialog.open) {
            dialog.showModal();
            dialog.querySelector<HTMLElement>('.cf-dialog__body')?.scrollTo(0, 0);
        }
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
    if (empty) return <p className="cf-empty-state">No records match these filters.</p>;
    return null;
}

export function Pager({ page, lastPage, perPage = 10, setPage, setPerPage }: { page: number; lastPage: number; perPage?: number; setPage: (page: number) => void; setPerPage?: (perPage: number) => void }) {
    return <div className="cf-pager"><span>Page <strong>{page}</strong> of {Math.max(1, lastPage)}</span>{setPerPage && <label className="cf-pager__size">Rows per page<Select aria-label="Rows per page" className="cf-input" onValueChange={(value) => setPerPage(Number(value))} value={perPage}>{[10, 25, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}</Select></label>}<div><button aria-label="Previous page" className="cf-page-control" disabled={page <= 1} onClick={() => setPage(page - 1)} type="button"><Icon name="previous"/></button><button aria-label="Next page" className="cf-page-control" disabled={page >= lastPage} onClick={() => setPage(page + 1)} type="button"><Icon name="next"/></button></div></div>;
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
