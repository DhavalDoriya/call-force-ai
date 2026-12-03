import * as React from 'react';
import * as RadixPopover from '@radix-ui/react-popover';
import * as RadixSelect from '@radix-ui/react-select';
import { Check, ChevronDown, Eye, EyeOff, X } from 'lucide-react';

type PasswordInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>;

export function PasswordInput({ className = '', ...props }: PasswordInputProps) {
    const [visible, setVisible] = React.useState(false);

    return <span className="cf-password-input">
        <input {...props} className={`cf-input ${className}`.trim()} type={visible ? 'text' : 'password'}/>
        <button aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible} className="cf-password-input__toggle" onClick={() => setVisible(!visible)} type="button">
            {visible ? <EyeOff aria-hidden="true" size={17}/> : <Eye aria-hidden="true" size={17}/>}
        </button>
    </span>;
}

export function ToggleSwitch({ checked, label, onChange, className = '' }: { checked: boolean; label: string; onChange: (checked: boolean) => void; className?: string }) {
    return <label className={`cf-setting-toggle ${checked ? 'is-active' : ''} ${className}`}>
        <input aria-label={label} checked={checked} onChange={(event) => onChange(event.target.checked)} role="switch" type="checkbox"/>
        <span className="cf-setting-toggle__label">{label}</span>
        <span aria-hidden="true" className="cf-setting-toggle__state"><span className="cf-switch__track"><span className="cf-switch__thumb"/></span><span>{checked ? 'Active' : 'Inactive'}</span></span>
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
    const [lastSelectedOption, setLastSelectedOption] = React.useState<SearchableOption>();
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

    const selectedOption = props.selectedOption ?? (lastSelectedOption?.value === props.value ? lastSelectedOption : undefined);

    return <SearchableSelect {...props} error={error} filterLocally={false} loading={loading} onSearchChange={setQuery} onValueChange={(value) => {
        setLastSelectedOption(value ? options.find((option) => option.value === value) : undefined);
        props.onValueChange(value);
    }} options={options} selectedOption={selectedOption}/>;
}

