import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Toaster, toast } from 'sonner';
import type { User } from './types/api';
import { ConfirmationDialog, Icon, SearchableSelect } from './workspace/components';
import type { IconName } from './workspace/types';

const AgentsPage = lazy(() => import('./features/agents/page').then((module) => ({ default: module.AgentsPage })));
const OrganizationsPage = lazy(() => import('./features/organizations/page').then((module) => ({ default: module.OrganizationsPage })));
const FinancePage = lazy(() => import('./workspace/finance').then((module) => ({ default: module.FinancePage })));
const AuditLogPage = lazy(() => import('./features/audit/page').then((module) => ({ default: module.AuditLogPage })));
const CampaignsPage = lazy(() => import('./features/campaigns/page').then((module) => ({ default: module.CampaignsPage })));
const GatewayPage = lazy(() => import('./features/billing/gateway-page').then((module) => ({ default: module.GatewayPage })));
const PackagesPage = lazy(() => import('./features/billing/packages-page').then((module) => ({ default: module.PackagesPage })));
const PaymentsPage = lazy(() => import('./features/billing/payments-page').then((module) => ({ default: module.PaymentsPage })));
const WalletPage = lazy(() => import('./features/billing/wallet-page').then((module) => ({ default: module.WalletPage })));
const OverviewPage = lazy(() => import('./workspace/overview').then((module) => ({ default: module.OverviewPage })));
const ProfilePage = lazy(() => import('./workspace/profile').then((module) => ({ default: module.ProfilePage })));

type Section = 'Overview' | 'Organizations' | 'Agents' | 'Packages' | 'Payments' | 'Gateway' | 'Finance' | 'Campaigns' | 'Wallet' | 'Audit log' | 'Profile';

const sectionPaths: Record<Section, string> = {
    Overview: '/workspace/overview', Organizations: '/workspace/organizations', Agents: '/workspace/agents',
    Packages: '/workspace/packages', Payments: '/workspace/payments', Gateway: '/workspace/gateway',
    Finance: '/workspace/finance', Campaigns: '/workspace/campaigns', Wallet: '/workspace/wallet',
    'Audit log': '/workspace/audit-log', Profile: '/workspace/profile',
};

function routeFromPath(pathname: string): { section?: Section; campaignId?: string } {
    const campaignMatch = pathname.match(/^\/workspace\/campaigns\/([^/]+)\/?$/);
    if (campaignMatch) {
        try {
            return { section: 'Campaigns', campaignId: decodeURIComponent(campaignMatch[1]) };
        } catch {
            return { section: 'Campaigns', campaignId: campaignMatch[1] };
        }
    }

    return { section: (Object.entries(sectionPaths) as Array<[Section, string]>).find(([, path]) => path === pathname)?.[0] };
}

const sectionIcons: Record<Section, IconName> = {
    Overview: 'overview', Organizations: 'organizations', Agents: 'agents', Packages: 'packages',
    Payments: 'payments', Gateway: 'gateway', Finance: 'finance', Campaigns: 'campaigns',
    Wallet: 'wallet', 'Audit log': 'audit', Profile: 'profile',
};

export function Workspace({ user, onSignOut }: { user: User; onSignOut: () => void }) {
    const [organizationId, setOrganizationId] = useState(user.organizations?.[0]?.id ?? '');
    const selectedMembership = user.organizations?.find((organization) => organization.id === organizationId);
    const sections: Section[] = user.account_type === 'organization'
        ? [...(selectedMembership?.role === 'member' ? [] : ['Wallet' as const]), 'Campaigns', 'Payments', 'Profile']
        : [
            'Overview', 'Organizations', 'Agents',
            ...(user.role === 'super_admin' ? ['Packages' as const] : []),
            ...(user.role === 'super_admin' || user.role === 'finance' ? ['Payments' as const, 'Finance' as const] : []),
            ...(user.role === 'super_admin' || user.role === 'support' ? ['Campaigns' as const] : []),
            ...(user.role === 'super_admin' ? ['Audit log' as const] : []),
            ...(user.role === 'super_admin' ? ['Gateway' as const] : []),
            'Profile',
        ];
    const [section, setSection] = useState<Section>(() => routeFromPath(window.location.pathname).section ?? sections[0]);
    const [campaignId, setCampaignId] = useState(() => routeFromPath(window.location.pathname).campaignId ?? '');
    const [confirmSignOut, setConfirmSignOut] = useState(false);
    const notify = useCallback((text: string, error = false): void => {
        if (error) {
            toast.error(text);
            return;
        }

        toast.success(text);
    }, []);

    useEffect(() => {
        if (window.location.pathname === '/checkout/success') {
            toast.success('Checkout completed. Wallet credits appear after Stripe confirms the payment.');
        } else if (window.location.pathname === '/checkout/cancel') {
            toast('Checkout was cancelled. No credits were charged.');
        }
    }, []);

    useEffect(() => {
        const syncSection = (): void => {
            const route = routeFromPath(window.location.pathname);
            const next = route.section;
            if (next && sections.includes(next)) {
                setSection(next);
                setCampaignId(route.campaignId ?? '');
                return;
            }
            const fallback = sections[0];
            setSection(fallback);
            setCampaignId('');
            if (!['/checkout/success', '/checkout/cancel'].includes(window.location.pathname)) {
                window.history.replaceState({}, '', sectionPaths[fallback]);
            }
        };
        syncSection();
        window.addEventListener('popstate', syncSection);
        return () => window.removeEventListener('popstate', syncSection);
    }, [user.role, user.account_type, organizationId]);

    const navigate = (item: Section): void => {
        if (item !== section || window.location.pathname !== sectionPaths[item]) {
            window.history.pushState({}, '', sectionPaths[item]);
            setSection(item);
            setCampaignId('');
        }
    };

    const navigateToCampaign = (id: string): void => {
        const path = `/workspace/campaigns/${encodeURIComponent(id)}`;
        if (window.location.pathname !== path) {
            window.history.pushState({}, '', path);
        }
        setSection('Campaigns');
        setCampaignId(id);
    };

    const returnToCampaignList = (): void => {
        window.history.replaceState({}, '', sectionPaths.Campaigns);
        setSection('Campaigns');
        setCampaignId('');
    };

    const props = { user, notify, organizationId };
    return <>
        <Toaster closeButton duration={5000} position="top-right" richColors />
        <main className="cf-app">
        <a className="cf-skip-link" href="#workspace-main">Skip to main content</a>
        <header className="cf-topbar">
            <div className="cf-brand"><span aria-hidden="true" className="cf-brand__mark"><Icon name="campaigns" size={20}/></span><span className="cf-brand__name">Call Force AI</span><span className="cf-brand__divider"/><span className="cf-brand__workspace">{user.account_type === 'staff' ? 'Operations console' : 'Organization workspace'}</span></div>
            <div className="cf-topbar__tools">
                {user.account_type === 'organization' && (user.organizations?.length ?? 0) > 1 && <label className="cf-organization-picker"><span>Organization</span><SearchableSelect aria-label="Current organization" options={user.organizations?.map((organization) => ({ value: organization.id, label: organization.name })) ?? []} onValueChange={setOrganizationId} value={organizationId}/></label>}
                <div className="cf-user"><span className="cf-user__name">{user.name}</span><span className="cf-user__role">{user.role.replaceAll('_', ' ')}</span></div>
                <button aria-label="Sign out" className="cf-signout" onClick={() => setConfirmSignOut(true)} type="button"><Icon name="logout" size={17}/><span>Sign out</span></button>
            </div>
        </header>
        <div className="cf-layout">
            <aside className="cf-sidebar">
                <p className="cf-sidebar__label">Workspace</p>
                <nav aria-label="Main navigation" className="cf-nav">{sections.map((item) => <a aria-current={section === item ? 'page' : undefined} className={`cf-nav__item ${section === item ? 'is-active' : ''}`} href={sectionPaths[item]} key={item} onClick={(event) => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); navigate(item); }}><Icon name={sectionIcons[item]}/><span>{item}</span></a>)}</nav>
                <div className="cf-sidebar__footer"><span className="cf-sidebar__status"/><span>{user.account_type === 'staff' ? 'Staff access' : `${selectedMembership?.role ?? 'Organization'} access`}</span></div>
            </aside>
            <section className={`cf-content ${section === 'Campaigns' && campaignId ? 'cf-content--campaign-detail' : ''}`} id="workspace-main" tabIndex={-1}>
                <div className="cf-page-transition" key={section}>
                    <Suspense fallback={<p className="cf-empty-state" role="status">Loading page…</p>}>
                        {section === 'Overview' && <OverviewPage {...props} />}
                        {section === 'Organizations' && <OrganizationsPage {...props} />}
                        {section === 'Agents' && <AgentsPage {...props} />}
                        {section === 'Packages' && <PackagesPage {...props} />}
                        {section === 'Payments' && <PaymentsPage {...props} />}
                        {section === 'Gateway' && <GatewayPage {...props} />}
                        {section === 'Finance' && <FinancePage {...props} />}
                        {section === 'Campaigns' && <CampaignsPage {...props} campaignId={campaignId} onCampaignNavigate={navigateToCampaign} onCampaignBack={returnToCampaignList} />}
                        {section === 'Wallet' && <WalletPage {...props} />}
                        {section === 'Audit log' && <AuditLogPage />}
                        {section === 'Profile' && <ProfilePage {...props} />}
                    </Suspense>
                </div>
            </section>
        </div>
        <ConfirmationDialog description="Sign out of Call Force AI on this device? You can sign in again at any time." onCancel={() => setConfirmSignOut(false)} onConfirm={() => { setConfirmSignOut(false); onSignOut(); }} open={confirmSignOut} title="Sign out?" confirmLabel="Sign out"/>
        </main>
    </>;
}
