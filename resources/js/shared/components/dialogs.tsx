import * as React from 'react';
import { Fragment } from 'react';
import { toast } from 'sonner';
import { Icon } from './icons';
import type { IconName } from '../icon-types';
import { buttonClass, secondaryButton } from './styles';
import { message } from '../utils';
import { useNativeDialogMotion } from '../useNativeDialogMotion';

export function Heading({ title, detail, action, icon }: { title: string; detail?: string; action?: React.ReactNode; icon?: IconName }) {
    return <div className="cf-page-heading"><div className="cf-page-heading__content">{icon && <Icon className="cf-page-heading__icon" name={icon} size={18}/>}<div><h2>{title}</h2>{detail && <p>{detail}</p>}</div></div>{action && <div className="cf-page-heading__actions">{action}</div>}</div>;
}

export function AccessibleDialog({ open, onClose, title, description, className = '', children }: { open: boolean; onClose: () => void; title: string; description?: string; className?: string; children: React.ReactNode }) {
    const { dialogRef, mounted, closing, onAnimationEnd } = useNativeDialogMotion(open, { unmountWhenClosed: true });
    const titleId = React.useId();
    const descriptionId = React.useId();

    React.useEffect(() => {
        if (open) dialogRef.current?.querySelector<HTMLElement>('.cf-dialog__body')?.scrollTo(0, 0);
    }, [open]);

    if (!mounted) return null;

    return <dialog aria-describedby={description ? descriptionId : undefined} aria-labelledby={titleId} className={`cf-dialog ${className} ${closing ? 'is-closing' : ''}`} onAnimationEnd={onAnimationEnd} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} ref={dialogRef}>
        <div className="cf-dialog__content">
            <header className="cf-dialog__header"><div><h2 id={titleId}>{title}</h2>{description && <p className="cf-dialog__description" id={descriptionId}>{description}</p>}</div><button aria-label={`Close ${title}`} className="cf-icon-button" onClick={onClose} type="button"><Icon name="close"/></button></header>
            <div className="cf-dialog__body">{children}</div>
        </div>
    </dialog>;
}

export function ConfirmationDialog({ open, onCancel, onConfirm, title, description, confirmLabel = 'Confirm', danger = false, busy = false }: { open: boolean; onCancel: () => void; onConfirm: () => void; title: string; description: string; confirmLabel?: string; danger?: boolean; busy?: boolean }) {
    const normalizedAction = confirmLabel.toLowerCase();
    const actionTone = danger ? 'cf-dialog__danger' : /^(activate|approve|enable)/.test(normalizedAction) ? 'cf-dialog__confirm--success' : /^(suspend|pause)/.test(normalizedAction) ? 'cf-dialog__confirm--warning' : 'cf-button--primary';

    return <AccessibleDialog description={description} onClose={onCancel} open={open} title={title}>
        <p>{description}</p>
        <div className="cf-dialog__actions"><button className={secondaryButton} disabled={busy} onClick={onCancel} type="button">Cancel</button><button className={`cf-button ${actionTone}`} disabled={busy} onClick={onConfirm} type="button"><Icon name={busy ? 'loader' : danger ? 'delete' : 'check'} size={16}/>{busy ? 'Working…' : confirmLabel}</button></div>
    </AccessibleDialog>;
}

export function ConfirmingForm({ children, onConfirm, title, description, confirmLabel = 'Confirm and save', busy = false, className = '' }: { children: React.ReactNode; onConfirm: () => void; title: string; description: string; confirmLabel?: string; busy?: boolean; className?: string }) {
    const [open, setOpen] = React.useState(false);
    return <><form className={className} onSubmit={(event) => { event.preventDefault(); setOpen(true); }}>{children}</form><ConfirmationDialog busy={busy} confirmLabel={confirmLabel} description={description} onCancel={() => setOpen(false)} onConfirm={() => { setOpen(false); onConfirm(); }} open={open} title={title}/></>;
}

export function ConfirmActionButton({ children, className, title, description, confirmLabel = 'Confirm', danger = false, disabled = false, onConfirm, icon, ariaLabel }: { children?: React.ReactNode; className?: string; title: string; description: string; confirmLabel?: string; danger?: boolean; disabled?: boolean; onConfirm: () => void; icon?: IconName; ariaLabel?: string }) {
    const [open, setOpen] = React.useState(false);
    const actionClass = danger ? 'cf-icon-action cf-icon-action--danger' : icon === 'edit' ? 'cf-icon-action cf-icon-action--edit' : 'cf-icon-action';
    return <><button aria-label={ariaLabel} className={className ?? actionClass} disabled={disabled} onClick={() => setOpen(true)} title={ariaLabel ?? title} type="button">{icon ? <Icon name={icon} size={16}/> : children}</button><ConfirmationDialog confirmLabel={confirmLabel} danger={danger} description={description} onCancel={() => setOpen(false)} onConfirm={() => { setOpen(false); onConfirm(); }} open={open} title={title}/></>;
}

export function StatusToggle({ label, active, disabled = false, onConfirm }: { label: string; active: boolean; disabled?: boolean; onConfirm: () => void }) {
    const [open, setOpen] = React.useState(false);
    const nextStatus = active ? 'inactive' : 'active';
    return <><button aria-checked={active} aria-label={`${label} status: ${active ? 'active' : 'inactive'}. Set ${nextStatus}.`} className={`cf-switch ${active ? 'is-active' : ''}`} disabled={disabled} onClick={() => setOpen(true)} role="switch" type="button"><span className="cf-switch__track"><span className="cf-switch__thumb"/></span><span>{active ? 'Active' : 'Inactive'}</span></button><ConfirmationDialog description={`${active ? 'Deactivate' : 'Activate'} ${label}?`} onCancel={() => setOpen(false)} onConfirm={() => { setOpen(false); onConfirm(); }} open={open} title={`${active ? 'Deactivate' : 'Activate'} organization`} confirmLabel={active ? 'Deactivate' : 'Activate'}/></>;
}

export function ExportDialogButton({ label = 'Export CSV', title, scope, filters, recordCount, disabled = false, onDownload }: { label?: string; title: string; scope: string; filters: Array<[string, string]>; recordCount?: number; disabled?: boolean; onDownload: () => void | Promise<void> }) {
    const [open, setOpen] = React.useState(false);
    const activeFilters = filters.filter(([, value]) => value && value !== 'Any');
    const download = async (): Promise<void> => {
        try {
            await onDownload();
            toast.success('CSV downloaded.');
        } catch (reason) {
            toast.error(message(reason));
        }
    };

    return <><button className={secondaryButton} disabled={disabled} onClick={() => setOpen(true)} type="button"><Icon name="export" size={16}/>{label}</button><AccessibleDialog description="Review the export contents and filters before downloading." onClose={() => setOpen(false)} open={open} title={title}>
        <dl className="cf-export-summary"><dt>File format</dt><dd>CSV</dd><dt>Data</dt><dd>{scope}</dd>{recordCount !== undefined && <><dt>Matching records</dt><dd>{new Intl.NumberFormat().format(recordCount)}</dd></>}{activeFilters.length > 0 ? activeFilters.map(([key, value]) => <Fragment key={key}><dt>{key}</dt><dd>{value}</dd></Fragment>) : <><dt>Filters</dt><dd>None — all available records in this scope</dd></>}</dl>
        <div className="cf-dialog__actions"><button className={secondaryButton} onClick={() => setOpen(false)} type="button">Cancel</button><button className={buttonClass} onClick={() => { setOpen(false); void download(); }} type="button"><Icon name="export" size={16}/>Download CSV</button></div>
    </AccessibleDialog></>;
}

