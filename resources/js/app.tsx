import { FormEvent, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ApiError } from './lib/api';
import { authApi } from './lib/auth';
import { agentApi } from './lib/agents';
import { consoleApi } from './lib/console';
import { organizationApi } from './lib/organizations';
import type { User } from './types/api';
import type { Agent, Organization } from './types';
import type { Campaign, DashboardSummary, FinanceCall } from './lib/console';

type Section = 'Overview' | 'Organizations' | 'Agents' | 'Campaigns' | 'Finance';

function App() {
    const [user, setUser] = useState<User | null>(null);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [section, setSection] = useState<Section>('Overview');
    const [records, setRecords] = useState<Array<Organization | Agent | Campaign | FinanceCall>>([]);
    const [summary, setSummary] = useState<DashboardSummary | null>(null);

    useEffect(() => {
        authApi.currentUser()
            .then((currentUser) => {
                setUser(currentUser);
                if (currentUser.account_type === 'organization') setSection('Campaigns');
            })
            .catch((reason: unknown) => {
                if (!(reason instanceof ApiError) || reason.status !== 401) {
                    setError(reason instanceof Error ? reason.message : 'Unable to check your session.');
                }
            });
    }, []);

    async function submitLogin(event: FormEvent<HTMLFormElement>): Promise<void> {
        event.preventDefault();
        setBusy(true);
        setError('');

        try {
            const currentUser = await authApi.login(email, password);
            setUser(currentUser);
            if (currentUser.account_type === 'organization') setSection('Campaigns');
        } catch (reason: unknown) {
            setError(reason instanceof Error ? reason.message : 'Sign in failed.');
        } finally {
            setBusy(false);
        }
    }

    async function signOut(): Promise<void> {
        setBusy(true);
        setError('');

        try {
            await authApi.logout();
            setUser(null);
            setPassword('');
        } catch (reason: unknown) {
            setError(reason instanceof Error ? reason.message : 'Sign out failed.');
        } finally {
            setBusy(false);
        }
    }

    useEffect(() => {
        if (!user) return;
        let active = true;
        setBusy(true);
        setError('');
        const load = async (): Promise<void> => {
            try {
                if (section === 'Overview') {
                    const result = await consoleApi.summary();
                    if (active) setSummary(result.data);
                } else if (section === 'Organizations') {
                    const result = await organizationApi.list();
                    if (active) setRecords(result.data);
                } else if (section === 'Agents') {
                    const result = await agentApi.list();
                    if (active) setRecords(result.data);
                } else if (section === 'Campaigns') {
                    const result = await consoleApi.campaigns(user.account_type === 'organization');
                    if (active) setRecords(result.data);
                } else {
                    const result = await consoleApi.financeCalls();
                    if (active) setRecords(result.data);
                }
            } catch (reason: unknown) {
                if (active) setError(reason instanceof Error ? reason.message : 'Unable to load this section.');
            } finally {
                if (active) setBusy(false);
            }
        };
        void load();
        return () => { active = false; };
    }, [user, section]);

    async function campaignAction(campaign: Campaign, action: 'start' | 'pause' | 'resume' | 'stop'): Promise<void> {
        setBusy(true);
        try {
            await consoleApi.campaignAction(campaign.id, action, user?.account_type === 'organization');
            const result = await consoleApi.campaigns(user?.account_type === 'organization');
            setRecords(result.data);
        } catch (reason: unknown) {
            setError(reason instanceof Error ? reason.message : 'Campaign action failed.');
        } finally {
            setBusy(false);
        }
    }

    async function importCampaignContacts(campaign: Campaign, file?: File): Promise<void> {
        if (!file) return;
        setBusy(true);
        setError('');
        try {
            const result = await consoleApi.importContacts(campaign.id, file, true);
            setError(`Import complete: ${result.data.accepted_count} accepted, ${result.data.rejected_count} rejected.`);
            const campaigns = await consoleApi.campaigns(true);
            setRecords(campaigns.data);
        } catch (reason: unknown) {
            setError(reason instanceof Error ? reason.message : 'Contact import failed.');
        } finally {
            setBusy(false);
        }
    }

    if (user) {
        const sections: Section[] = user.account_type === 'staff'
            ? ['Overview', 'Organizations', 'Agents', ...(['super_admin', 'support'].includes(user.role) ? ['Campaigns' as const] : []), ...(['super_admin', 'finance'].includes(user.role) ? ['Finance' as const] : [])]
            : ['Campaigns'];
        return (
            <main className="min-h-screen bg-slate-50 text-slate-900">
                <header className="border-b border-slate-200 bg-white px-6 py-5">
                    <div className="mx-auto flex max-w-7xl items-center justify-between">
                        <div><p className="text-sm font-medium uppercase tracking-widest text-indigo-600">Call Force AI</p><h1 className="mt-1 text-2xl font-semibold">Operations console</h1></div>
                        <div className="flex items-center gap-4"><span className="text-sm text-slate-600">{user.name}</span><button className="rounded-lg border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-50" disabled={busy} onClick={() => void signOut()} type="button">Sign out</button></div>
                    </div>
                </header>
                <div className="mx-auto grid max-w-7xl gap-6 px-6 py-8 md:grid-cols-[210px_1fr]">
                    <nav className="flex gap-2 overflow-x-auto md:flex-col">{sections.map((item) => <button key={item} className={`rounded-lg px-4 py-3 text-left text-sm font-medium ${section === item ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-100'}`} onClick={() => setSection(item)} type="button">{item}</button>)}</nav>
                    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                        <div className="mb-6 flex items-center justify-between"><div><h2 className="text-xl font-semibold">{section}</h2><p className="mt-1 text-sm text-slate-500">{busy ? 'Loading…' : 'Live data from your workspace'}</p></div></div>
                        {error && <p className="mb-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
                        {section === 'Overview' && summary && <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{[
                            ['Active organizations', summary.organizations.active], ['Inactive organizations', summary.organizations.inactive], ['Active agents', summary.active_agents], ['Calls this month', summary.calls_this_month],
                        ].map(([label, value]) => <article key={label} className="rounded-xl border border-slate-200 p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-3xl font-semibold">{value}</p></article>)}</div>}
                        {section !== 'Overview' && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="border-b text-xs uppercase text-slate-500"><tr>{tableHeaders(section).map((header) => <th className="px-3 py-3" key={header}>{header}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{records.map((record) => <tr key={recordKey(record)}><td className="px-3 py-3 font-medium">{displayName(record)}</td><td className="px-3 py-3">{displaySecondary(record, section)}</td><td className="px-3 py-3">{displayStatus(record, section)}</td>{section === 'Campaigns' && <td className="flex flex-wrap gap-2 px-3 py-3">{campaignActions(record as Campaign).map((action) => <button className="rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50 disabled:opacity-50" disabled={busy} key={action} onClick={() => void campaignAction(record as Campaign, action)} type="button">{action}</button>)}{user.account_type === 'organization' && (record as Campaign).status === 'draft' && <label className="cursor-pointer rounded border border-slate-300 px-2 py-1 text-xs hover:bg-slate-50">Import CSV/XLSX<input accept=".csv,.txt,.xlsx" className="hidden" disabled={busy} onChange={(event) => void importCampaignContacts(record as Campaign, event.target.files?.[0])} type="file" /></label>}</td>}</tr>)}</tbody></table>{records.length === 0 && <p className="py-8 text-center text-sm text-slate-500">No records found.</p>}</div>}
                    </section>
                </div>
            </main>
        );
    }

    return (
        <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-10 text-slate-900">
            <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
                <p className="text-sm font-medium uppercase tracking-widest text-indigo-600">Call Force AI</p>
                <h1 className="mt-3 text-2xl font-semibold">Sign in to your workspace</h1>
                <p className="mt-2 text-sm text-slate-600">Use your staff or organization account.</p>

                <form className="mt-8 space-y-5" onSubmit={(event) => void submitLogin(event)}>
                    <label className="block text-sm font-medium">
                        Email address
                        <input
                            autoComplete="email"
                            className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                            onChange={(event) => setEmail(event.target.value)}
                            required
                            type="email"
                            value={email}
                        />
                    </label>
                    <label className="block text-sm font-medium">
                        Password
                        <input
                            autoComplete="current-password"
                            className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                            onChange={(event) => setPassword(event.target.value)}
                            required
                            type="password"
                            value={password}
                        />
                    </label>
                    {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p>}
                    <button
                        className="w-full rounded-lg bg-indigo-600 px-4 py-3 font-medium text-white hover:bg-indigo-700 disabled:cursor-wait disabled:opacity-60"
                        disabled={busy}
                        type="submit"
                    >
                        {busy ? 'Signing in…' : 'Sign in'}
                    </button>
                </form>
            </section>
        </main>
    );
}

function tableHeaders(section: Section): string[] {
    return section === 'Organizations' ? ['Organization', 'Code', 'Status'] : section === 'Agents' ? ['Agent', 'Organization', 'Status'] : section === 'Campaigns' ? ['Campaign', 'Organization', 'Status', 'Actions'] : ['Call', 'Organization / Agent', 'Status'];
}

function recordKey(record: Organization | Agent | Campaign | FinanceCall): string {
    return 'call_id' in record ? record.call_id : record.id;
}

function displayName(record: Organization | Agent | Campaign | FinanceCall): string {
    if ('call_id' in record) return record.call_id.slice(0, 8);
    if ('code' in record) return record.name;
    return record.name;
}

function displaySecondary(record: Organization | Agent | Campaign | FinanceCall, section: Section): string {
    if ('call_id' in record) return `${record.organization.name} / ${record.agent.name}`;
    if (section === 'Organizations' && 'code' in record) return record.code;
    if (section === 'Agents' && 'organization' in record) return record.organization?.name ?? '—';
    if ('organization' in record) return record.organization?.name ?? '—';
    return '—';
}

function displayStatus(record: Organization | Agent | Campaign | FinanceCall, section: Section): string {
    return section === 'Finance' && 'profit_minor' in record ? `${record.status} · ${(record.profit_minor / 100).toFixed(2)} ${record.currency}` : record.status;
}

function campaignActions(campaign: Campaign): Array<'start' | 'pause' | 'resume' | 'stop'> {
    if (campaign.status === 'draft') return ['start'];
    if (campaign.status === 'queued' || campaign.status === 'running') return ['pause', 'stop'];
    if (campaign.status === 'paused') return ['resume', 'stop'];
    return [];
}

const rootElement = document.getElementById('app');
if (rootElement) {
    createRoot(rootElement).render(<App />);
}
