import * as React from 'react';
import * as Common from './components';
import type { Campaign } from '../lib/console';
import type { CampaignActivityEvent, CampaignContact, CampaignDetail, CampaignProgress } from '../lib/workspace';
import type { IconName } from './types';

type CampaignDetailsPageProps = {
    campaign: CampaignDetail;
    progress: CampaignProgress | null;
    contacts: CampaignContact[];
    contactsLoading: boolean;
    contactsError: string;
    contactsPage: number;
    contactsLastPage: number;
    contactsPerPage: number;
    contactsTotal: number;
    contactSearch: string;
    contactStatus: string;
    busy: boolean;
    onBack: () => void;
    onRetryDetails: () => void;
    onExport: () => void;
    onSearch: (search: string) => void;
    onStatusChange: (status: string) => void;
    onPageChange: (page: number) => void;
    onPerPageChange: (perPage: number) => void;
    onRetryContacts: () => void;
    onImport: (file?: File) => void;
    canImport: boolean;
    onCampaignAction: (campaign: Campaign, verb: 'start' | 'pause' | 'resume' | 'stop') => void;
    campaignActions: (campaign: Campaign) => Array<'start' | 'pause' | 'resume' | 'stop'>;
    detailsError: string;
};

export function CampaignDetailsPage({
    campaign,
    progress,
    contacts,
    contactsLoading,
    contactsError,
    contactsPage,
    contactsLastPage,
    contactsPerPage,
    contactsTotal,
    contactSearch,
    contactStatus,
    busy,
    onBack,
    onRetryDetails,
    onExport,
    onSearch,
    onStatusChange,
    onPageChange,
    onPerPageChange,
    onRetryContacts,
    onImport,
    canImport,
    onCampaignAction,
    campaignActions,
    detailsError,
}: CampaignDetailsPageProps) {
    const importInput = React.useRef<HTMLInputElement>(null);
    const counts = progress?.by_status ?? {};
    const processed = progress
        ? Math.max(0, progress.total - (counts.pending ?? 0) - (counts.dialing ?? 0) - (counts.in_progress ?? 0))
        : 0;
    const remaining = progress ? Math.max(0, progress.total - processed) : 0;
    const activeContactIds = new Set(progress?.active_contacts.map((contact) => contact.id) ?? []);
    const statuses = campaignActions(campaign);

    return <div className="cf-campaign-page">
        <header className="cf-campaign-page__header">
            <div className="cf-campaign-page__title">
                <nav aria-label="Breadcrumb" className="cf-campaign-breadcrumb"><button onClick={onBack} type="button">Campaigns</button><Common.Icon name="chevronRight" size={14}/><span>{campaign.name}</span></nav>
                <div className="cf-campaign-page__heading"><h1>{campaign.name}</h1><Common.StatusBadge value={campaign.status}/></div>
                <p><Common.Icon name="phone" size={14}/>{campaign.outbound_number ?? 'Caller number unavailable'}<span aria-hidden="true">·</span>{(campaign.organization?.name ?? 'Campaign details')}</p>
            </div>
            <div className="cf-campaign-actions">
                {statuses.map((verb) => <CampaignActionButton
                    campaign={campaign}
                    disabled={busy || (verb === 'start' && campaign.contact_count === 0)}
                    key={verb}
                    onSelect={(action) => onCampaignAction(campaign, action)}
                    title={verb === 'start' && campaign.contact_count === 0 ? 'Import contacts before starting this campaign' : undefined}
                    verb={verb}
                />)}
                <Common.ExportDialogButton
                    filters={ [['Campaign', campaign.name], ['Status', campaign.status]] }
                    onDownload={onExport}
                    scope={`Contacts and outcomes for ${campaign.name}`}
                    title="Export campaign report"
                />
            </div>
        </header>
        {detailsError && <div className="cf-campaign-inline-error" role="alert"><span>{detailsError}</span><button className="cf-button cf-button--secondary" onClick={onRetryDetails} type="button">Retry</button></div>}
        <div className="cf-campaign-layout">
            <section aria-label="Campaign contacts" className="cf-campaign-contacts-panel">
                {progress
                    ? <CampaignStatistics completed={processed} progress={progress} remaining={remaining}/>
                    : <p className="cf-campaign-loading" role="status"><span className="cf-spinner"/>Loading campaign progress…</p>}
                <div className="cf-campaign-contact-heading">
                    <div><h2>Contacts</h2><p>Search and review campaign outcomes.</p></div>
                    <div className="cf-campaign-contact-heading__tools"><span>{contactsTotal.toLocaleString()} total</span>
                        {canImport && campaign.status === 'draft' && <>
                            <input accept=".csv,.txt,.xlsx" aria-label="Choose campaign contact file" className="cf-campaign-import__input" disabled={busy} onChange={(event) => { onImport(event.target.files?.[0]); event.target.value = ''; }} ref={importInput} type="file"/>
                            <button className="cf-button cf-button--primary cf-campaign-import__button" disabled={busy} onClick={() => importInput.current?.click()} type="button"><Common.Icon name="plus" size={15}/>{busy ? 'Importing…' : 'Import contacts'}</button>
                        </>}
                    </div>
                </div>
                <ContactOutcomeTabs onChange={onStatusChange} progress={progress} value={contactStatus}/>
                <div className="cf-campaign-contact-filters">
                    <label className="cf-campaign-contact-search">
                        <Common.Icon name="filter" size={16}/>
                        <input aria-label="Search campaign contacts" autoComplete="off" onChange={(event) => onSearch(event.target.value)} placeholder="Search contact name or phone…" type="search" value={contactSearch}/>
                    </label>
                </div>
                {contactsError && <div className="cf-campaign-inline-error" role="alert"><span>{contactsError}</span><button className="cf-button cf-button--secondary" onClick={onRetryContacts} type="button">Retry</button></div>}
                <div className="cf-campaign-contact-table">
                    <Common.DataTable
                        busy={contactsLoading}
                        empty={!contacts.length}
                        headings={['Phone', 'Name', 'Status', 'Attempts', 'Duration', 'Failure reason']}
                    >
                        <>{contacts.map((contact) => <tr className={activeContactIds.has(contact.id) ? 'is-campaign-contact-active' : undefined} key={contact.id}>
                            <td>{contact.phone_e164}</td>
                            <td>{contact.name || '—'}</td>
                            <td><ContactStatus status={contact.status}/></td>
                            <td>{contact.attempts}</td>
                            <td>{formatDuration(contact.duration_seconds)}</td>
                            <td className="cf-campaign-failure" title={contact.last_failure_reason ?? undefined}>{contact.last_failure_reason ?? '—'}</td>
                        </tr>)}</>
                    </Common.DataTable>
                </div>
                {canImport && campaign.status === 'draft' && campaign.contact_count === 0 && <p className="cf-campaign-empty-hint">Import a contact list before starting this campaign.</p>}
                <div className="cf-campaign-contact-footer">
                    <span>Showing {contacts.length ? ((contactsPage - 1) * contactsPerPage + 1).toLocaleString() : 0}–{Math.min(contactsPage * contactsPerPage, contactsTotal).toLocaleString()} of {contactsTotal.toLocaleString()}</span>
                    <Common.Pager page={contactsPage} lastPage={contactsLastPage} perPage={contactsPerPage} setPage={onPageChange} setPerPage={onPerPageChange}/>
                </div>
            </section>
            <AICallerPanel campaign={campaign} progress={progress}/>
        </div>
    </div>;
}

function CampaignStatistics({ completed, progress, remaining }: { completed: number; progress: CampaignProgress; remaining: number }) {
    const percent = progress.total ? completed / progress.total * 100 : 0;
    const formattedPercent = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(percent);
    const stats: Array<{ label: string; value: number; icon: IconName; tone: string }> = [
        { label: 'Total contacts', value: progress.total, icon: 'users', tone: 'total' },
        { label: 'Completed', value: progress.by_status.ended ?? 0, icon: 'check', tone: 'ended' },
        { label: 'Pending', value: progress.by_status.pending ?? 0, icon: 'clock', tone: 'pending' },
        { label: 'Failed', value: progress.by_status.failed ?? 0, icon: 'alert', tone: 'failed' },
        { label: 'Dialing', value: progress.by_status.dialing ?? 0, icon: 'phone', tone: 'dialing' },
        { label: 'In progress', value: progress.by_status.in_progress ?? 0, icon: 'phoneCall', tone: 'in-progress' },
    ];

    return <div className="cf-campaign-overview">
        <div aria-label="Campaign contact counts" className="cf-campaign-stat-grid">
            {stats.map((stat) => <div className={`cf-campaign-stat cf-campaign-stat--${stat.tone}`} key={stat.label}>
                <span className="cf-campaign-stat__icon"><Common.Icon name={stat.icon} size={15}/></span>
                <span className="cf-campaign-stat__copy"><strong>{stat.value.toLocaleString()}</strong><span>{stat.label}</span></span>
            </div>)}
        </div>
        <div className="cf-campaign-progress-block">
            <div className="cf-campaign-progress-block__labels"><strong>Progress</strong><span>{completed.toLocaleString()} / {progress.total.toLocaleString()} completed <b>{formattedPercent}%</b></span></div>
            <div aria-label={`${formattedPercent}% of contacts completed`} aria-valuemax={100} aria-valuemin={0} aria-valuenow={percent} className="cf-campaign-progress-bar" role="progressbar"><span style={{ width: `${percent}%` }}/></div>
            <div className="cf-campaign-progress-block__footer"><span>{completed.toLocaleString()} completed</span><span>{remaining.toLocaleString()} remaining</span></div>
        </div>
    </div>;
}

function ContactOutcomeTabs({ onChange, progress, value }: { onChange: (value: string) => void; progress: CampaignProgress | null; value: string }) {
    const counts = progress?.by_status ?? {};
    const options: Array<{ value: string; label: string; count: number }> = [
        { value: '', label: 'All', count: progress?.total ?? 0 },
        { value: 'pending', label: 'Pending', count: counts.pending ?? 0 },
        { value: 'dialing', label: 'Dialing', count: counts.dialing ?? 0 },
        { value: 'in_progress', label: 'In progress', count: counts.in_progress ?? 0 },
        { value: 'ended', label: 'Completed', count: counts.ended ?? 0 },
        { value: 'declined', label: 'Declined', count: counts.declined ?? 0 },
        { value: 'unanswered', label: 'Unanswered', count: counts.unanswered ?? 0 },
        { value: 'failed', label: 'Failed', count: counts.failed ?? 0 },
        { value: 'cancelled', label: 'Cancelled', count: counts.cancelled ?? 0 },
    ];

    return <div aria-label="Filter contacts by outcome" className="cf-campaign-outcome-tabs">
        {options.map((option) => <button aria-pressed={value === option.value} className={value === option.value ? 'is-active' : ''} key={option.value || 'all'} onClick={() => onChange(option.value)} type="button"><span>{option.label}</span><strong>{option.count.toLocaleString()}</strong></button>)}
    </div>;
}

function AICallerPanel({ campaign, progress }: { campaign: CampaignDetail; progress: CampaignProgress | null }) {
    const [activityOpen, setActivityOpen] = React.useState(false);
    const activeContacts = progress?.active_contacts ?? [];
    const activity = progress?.recent_activity ?? [];
    const queueActive = ['queued', 'running'].includes(campaign.status);
    let emptyState = 'The simulation is ready when you start this campaign.';

    if (campaign.status === 'paused') {
        emptyState = 'Campaign paused. Resume it to continue simulating calls.';
    } else if (campaign.status === 'completed') {
        emptyState = 'Campaign completed. All contacts have been processed.';
    } else if (campaign.status === 'stopped') {
        emptyState = 'Campaign stopped. No more contacts will be called.';
    } else if (campaign.status === 'failed') {
        emptyState = 'Campaign failed. Review contact outcomes for details.';
    } else if (queueActive && activeContacts.length === 0) {
        emptyState = 'Waiting for the next contact. Confirm a queue worker is running if this continues.';
    }

    return <section aria-label="AI caller" className="cf-campaign-caller-panel">
        <div className="cf-campaign-panel-heading"><div><span className="cf-campaign-panel-kicker"><Common.Icon name="queue" size={14}/>Simulation mode</span><h3>AI caller</h3><p>No real calls are placed.</p></div><div className="cf-campaign-panel-heading__tools"><button aria-haspopup="dialog" className="cf-campaign-activity-trigger" onClick={() => setActivityOpen(true)} type="button"><Common.Icon name="clock" size={14}/><span>Recent activity</span><span className="cf-campaign-activity-trigger__count">{activity.length}</span></button><span className={`cf-campaign-live-state ${activeContacts.length ? 'is-live' : ''}`}><i aria-hidden="true"/>{activeContacts.length ? `${activeContacts.length} active` : 'Standby'}</span></div></div>
        <div className="cf-campaign-caller-stage">
            {activeContacts.length > 0
                ? activeContacts.map((contact) => <ActiveCallCard contact={contact} key={contact.id}/>)
                : <div className="cf-campaign-caller-empty"><span aria-hidden="true" className={`cf-campaign-phone-orbit ${queueActive ? 'is-waiting' : ''}`}><Common.Icon name={campaign.status === 'completed' ? 'check' : campaign.status === 'paused' ? 'pause' : 'phone'} size={25}/></span><strong>{emptyState}</strong></div>}
        </div>
        <ActivityDrawer events={activity} onClose={() => setActivityOpen(false)} open={activityOpen}/>
    </section>;
}

function ActivityDrawer({ events, onClose, open }: { events: CampaignActivityEvent[]; onClose: () => void; open: boolean }) {
    const dialogRef = React.useRef<HTMLDialogElement>(null);

    React.useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;
        if (open && !dialog.open) dialog.showModal();
        if (!open && dialog.open) dialog.close();
    }, [open]);

    return <dialog aria-labelledby="campaign-activity-heading" className="cf-campaign-activity-drawer" onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} ref={dialogRef}>
        <div className="cf-campaign-activity-drawer__header"><div><h3 id="campaign-activity-heading">Recent activity</h3><p>Updates from saved campaign and call records.</p></div><button aria-label="Close recent activity" className="cf-campaign-activity-drawer__close" onClick={onClose} type="button"><Common.Icon name="close" size={18}/></button></div>
        <div className="cf-campaign-activity-drawer__summary"><Common.Icon name="clock" size={16}/><span>{events.length} {events.length === 1 ? 'update' : 'updates'}</span></div>
        {events.length
            ? <ol aria-live="polite" className="cf-campaign-activity__list" role="log">{events.map((event) => <ActivityItem event={event} key={event.id}/>)}</ol>
            : <p className="cf-campaign-activity__empty">Activity will appear as the campaign is processed.</p>}
    </dialog>;
}

function ActiveCallCard({ contact }: { contact: CampaignProgress['active_contacts'][number] }) {
    const [now, setNow] = React.useState(() => Date.now());

    React.useEffect(() => {
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, []);

    const elapsed = contact.last_attempt_at
        ? Math.max(0, Math.floor((now - Date.parse(contact.last_attempt_at)) / 1000))
        : 0;
    const stateLabel = contact.status === 'in_progress' ? 'AI call in progress' : 'Dialing';

    return <article aria-label={`${stateLabel} ${contact.phone_e164}`} className="cf-campaign-active-call">
        <div aria-hidden="true" className="cf-campaign-waveform">{Array.from({ length: 27 }, (_, index) => <i key={index}/>)}</div>
        <span aria-hidden="true" className="cf-campaign-phone-orbit is-active"><Common.Icon name="phoneCall" size={27}/></span>
        <span className="cf-campaign-call-status"><i aria-hidden="true"/>{stateLabel}</span>
        <strong className="cf-campaign-active-call__phone">{contact.phone_e164}</strong>
        <span className="cf-campaign-active-call__name">{contact.name || 'Campaign contact'}</span>
        <span className="cf-campaign-active-call__meta">Attempt {contact.attempts} <b>·</b> {formatDuration(elapsed)}</span>
        <div aria-hidden="true" className="cf-simulated-keypad">{['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].map((digit) => <span key={digit}>{digit}</span>)}</div>
    </article>;
}

function ActivityItem({ event }: { event: CampaignActivityEvent }) {
    const label = event.type === 'campaign_started'
        ? 'Campaign started'
        : event.type === 'dialing_started'
            ? 'Dialing started'
            : `Outcome recorded: ${(event.outcome ?? 'unknown').replaceAll('_', ' ')}`;
    const contact = event.contact_name || event.phone_e164;

    return <li className="cf-campaign-activity__item">
        <span aria-hidden="true" className={`cf-campaign-activity__dot cf-campaign-activity__dot--${event.type}`}/>
        <div><strong>{label}</strong><span>{contact ? `${contact}${event.attempt ? ` · Attempt ${event.attempt}` : ''}` : 'Campaign activity'}</span></div>
        <time dateTime={event.occurred_at}>{new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(event.occurred_at))}</time>
    </li>;
}

function ContactStatus({ status }: { status: string }) {
    const icons: Record<string, IconName> = {
        pending: 'clock',
        dialing: 'phone',
        in_progress: 'phoneCall',
        ended: 'check',
        declined: 'declined',
        unanswered: 'unanswered',
        failed: 'alert',
        cancelled: 'stop',
    };

    return <span className={`cf-campaign-contact-status cf-campaign-contact-status--${status}`}><Common.Icon name={icons[status] ?? 'clock'} size={13}/>{status.replaceAll('_', ' ')}</span>;
}

function CampaignActionButton({ campaign, verb, onSelect, disabled = false, title }: { campaign: Campaign; verb: 'start' | 'pause' | 'resume' | 'stop'; onSelect: (verb: 'start' | 'pause' | 'resume' | 'stop') => void; disabled?: boolean; title?: string }) {
    const icon: Record<'start' | 'pause' | 'resume' | 'stop', IconName> = { start: 'play', pause: 'pause', resume: 'play', stop: 'stop' };
    const label = verb.charAt(0).toUpperCase() + verb.slice(1);

    return <button aria-label={`${label} campaign ${campaign.name}`} className={`cf-button cf-button--secondary cf-campaign-action ${verb === 'stop' ? 'cf-campaign-stop' : ''}`} disabled={disabled} onClick={() => onSelect(verb)} title={title ?? `${label} campaign`} type="button"><Common.Icon name={icon[verb]} size={15}/><span>{label}</span></button>;
}

function formatDuration(totalSeconds: number): string {
    const seconds = Math.max(0, Math.floor(totalSeconds));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainder = seconds % 60;

    return hours > 0
        ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
        : `${minutes}:${String(remainder).padStart(2, '0')}`;
}
