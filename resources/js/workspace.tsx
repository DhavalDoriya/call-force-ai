import { useEffect, useState } from 'react';
import type { User } from './types/api';
import { ConfirmationDialog, Icon, inputClass } from './workspace/components';
import type { IconName } from './workspace/types';
import { AgentsPage, OrganizationsPage } from './workspace/organizations';
import { FinancePage } from './workspace/finance';
import { AuditLogPage, CampaignsPage } from './workspace/activity';
import { GatewayPage, PackagesPage, PaymentsPage, WalletPage } from './workspace/billing';
import { OverviewPage } from './workspace/overview';

type Section = 'Overview' | 'Organizations' | 'Agents' | 'Packages' | 'Payments' | 'Gateway' | 'Finance' | 'Campaigns' | 'Wallet' | 'Audit log';

const sectionIcons: Record<Section, IconName> = {
    Overview: 'overview', Organizations: 'organizations', Agents: 'agents', Packages: 'packages',
    Payments: 'payments', Gateway: 'gateway', Finance: 'finance', Campaigns: 'campaigns',
    Wallet: 'wallet', 'Audit log': 'audit',
};

export function Workspace({ user, onSignOut }: { user: User; onSignOut: () => void }) {
    const [organizationId, setOrganizationId] = useState(user.organizations?.[0]?.id ?? '');
    const selectedMembership = user.organizations?.find((organization) => organization.id === organizationId);
    const sections: Section[] = user.account_type === 'organization'
        ? [...(selectedMembership?.role === 'member' ? [] : ['Wallet' as const]), 'Campaigns', 'Payments']
        : [
            'Overview', 'Organizations', 'Agents',
            ...(user.role === 'super_admin' ? ['Packages' as const] : []),
            ...(user.role === 'super_admin' || user.role === 'finance' ? ['Payments' as const, 'Finance' as const] : []),
            ...(user.role === 'super_admin' || user.role === 'support' ? ['Campaigns' as const] : []),
            ...(user.role === 'super_admin' ? ['Audit log' as const] : []),
            ...(user.role === 'super_admin' ? ['Gateway' as const] : []),
        ];
    const [section, setSection] = useState<Section>(sections[0]);
    const [confirmSignOut, setConfirmSignOut] = useState(false);
    const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(() => {
        if (window.location.pathname === '/checkout/success') return { text: 'Checkout completed. Wallet credits appear after Stripe confirms the payment.', error: false };
        if (window.location.pathname === '/checkout/cancel') return { text: 'Checkout was cancelled. No credits were charged.', error: false };
        return null;
    });
    const notify = (text: string, error = false): void => setNotice({ text, error });

    useEffect(() => {
        if (!sections.includes(section)) setSection(sections[0]);
    }, [user.role, user.account_type, organizationId]);

    const props = { user, notify, organizationId };
    return <main className="cf-app">
        <a className="cf-skip-link" href="#workspace-main">Skip to main content</a>
        <header className="cf-topbar">
            <div className="cf-brand"><span aria-hidden="true" className="cf-brand__mark"><Icon name="campaigns" size={20}/></span><span className="cf-brand__name">Call Force AI</span><span className="cf-brand__divider"/><span className="cf-brand__workspace">{user.account_type === 'staff' ? 'Operations console' : 'Organization workspace'}</span></div>
            <div className="cf-topbar__tools">
                {user.account_type === 'organization' && (user.organizations?.length ?? 0) > 1 && <label className="cf-organization-picker"><span>Organization</span><select aria-label="Current organization" className={inputClass} onChange={(event) => setOrganizationId(event.target.value)} value={organizationId}>{user.organizations?.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}</select></label>}
                <div className="cf-user"><span className="cf-user__name">{user.name}</span><span className="cf-user__role">{user.role.replaceAll('_', ' ')}</span></div>
                <button aria-label="Sign out" className="cf-signout" onClick={() => setConfirmSignOut(true)} type="button"><Icon name="logout" size={17}/><span>Sign out</span></button>
            </div>
        </header>
        <div className="cf-layout">
            <aside className="cf-sidebar">
                <p className="cf-sidebar__label">Workspace</p>
                <nav aria-label="Main navigation" className="cf-nav">{sections.map((item, index) => <button aria-current={section === item ? 'page' : undefined} className={`cf-nav__item ${section === item ? 'is-active' : ''}`} key={item} onClick={() => setSection(item)} type="button"><span className="cf-nav__index">{String(index + 1).padStart(2, '0')}</span><Icon name={sectionIcons[item]}/><span>{item}</span></button>)}</nav>
                <div className="cf-sidebar__footer"><span className="cf-sidebar__status"/><span>{user.account_type === 'staff' ? 'Staff access' : `${selectedMembership?.role ?? 'Organization'} access`}</span></div>
            </aside>
            <section className="cf-content" id="workspace-main" tabIndex={-1}>
                {notice && <div className={`cf-notice ${notice.error ? 'is-error' : 'is-success'}`} role={notice.error ? 'alert' : 'status'}><span className="cf-notice__icon"><Icon name={notice.error ? 'alert' : 'check'} size={17}/></span><p>{notice.text}</p><button aria-label="Dismiss message" className="cf-icon-button" onClick={() => setNotice(null)} type="button"><Icon name="close" size={17}/></button></div>}
                {section === 'Overview' && <OverviewPage {...props} />}
                {section === 'Organizations' && <OrganizationsPage {...props} />}
                {section === 'Agents' && <AgentsPage {...props} />}
                {section === 'Packages' && <PackagesPage {...props} />}
                {section === 'Payments' && <PaymentsPage {...props} />}
                {section === 'Gateway' && <GatewayPage {...props} />}
                {section === 'Finance' && <FinancePage {...props} />}
                {section === 'Campaigns' && <CampaignsPage {...props} />}
                {section === 'Wallet' && <WalletPage {...props} />}
                {section === 'Audit log' && <AuditLogPage />}
            </section>
        </div>
        <ConfirmationDialog description="Sign out of Call Force AI on this device? You can sign in again at any time." onCancel={() => setConfirmSignOut(false)} onConfirm={() => { setConfirmSignOut(false); onSignOut(); }} open={confirmSignOut} title="Sign out?" confirmLabel="Sign out"/>
    </main>;
}
