import { FormEvent, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import QRCode from 'react-qr-code';
import { ApiError, prepareCsrfSession } from './lib/api';
import { authApi } from './lib/auth';
import { securityApi, type TwoFactorSetup } from './lib/security';
import { Workspace } from './workspace';
import type { User } from './types/api';

const inputClass = 'cf-input';
const buttonClass = 'cf-button cf-button--primary cf-auth-submit disabled:cursor-wait disabled:opacity-60';

function App() {
    const [user, setUser] = useState<User | null>(null);
    const [checking, setChecking] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [challenge, setChallenge] = useState(false);
    const [recoveryMode, setRecoveryMode] = useState(false);
    const [twoFactorSetup, setTwoFactorSetup] = useState<TwoFactorSetup | null>(null);
    const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
    const [setupConfirmed, setSetupConfirmed] = useState(false);
    const [inviteToken] = useState(() => new URLSearchParams(window.location.search).get('token') ?? new URLSearchParams(window.location.search).get('invite'));

    useEffect(() => {
        let active = true;
        const restore = async () => {
            try {
                const currentUser = await authApi.currentUser();
                if (!active) return;
                setUser(currentUser);
                if (currentUser.account_type === 'staff' && currentUser.role === 'super_admin') {
                    const status = await securityApi.status();
                    if (!active) return;
                    if (!status.data.enabled && !status.data.setup_skipped) {
                        const setup = await securityApi.setup();
                        if (active) setTwoFactorSetup(setup.data);
                    }
                }
            } catch (reason) {
                if (active && (!(reason instanceof ApiError) || reason.status !== 401)) setError(message(reason));
            } finally {
                if (active) setChecking(false);
            }
        };
        void restore();
        return () => { active = false; };
    }, []);

    async function submitLogin(event: FormEvent<HTMLFormElement>): Promise<void> {
        event.preventDefault(); setBusy(true); setError('');
        try {
            await prepareCsrfSession();
            const response = await securityApi.login(email, password);
            if ('two_factor_required' in response.data) {
                setChallenge(true);
            } else {
                await acceptUser(response.data);
            }
        } catch (reason) { setError(message(reason)); }
        finally { setBusy(false); }
    }

    async function verifyCode(value: string): Promise<void> {
        setBusy(true); setError('');
        try {
            const response = await securityApi.verifyLogin(recoveryMode ? { recovery_code: value } : { code: value });
            setChallenge(false);
            await acceptUser(response.data);
        } catch (reason) { setError(message(reason)); }
        finally { setBusy(false); }
    }

    async function acceptUser(currentUser: User): Promise<void> {
        setUser(currentUser);
        if (currentUser.account_type === 'staff' && currentUser.role === 'super_admin') {
            const status = await securityApi.status();
            if (!status.data.enabled && !status.data.setup_skipped) setTwoFactorSetup((await securityApi.setup()).data);
        }
    }

    async function confirmTwoFactor(code: string): Promise<void> {
        setBusy(true); setError('');
        try {
            const response = await securityApi.confirm(code);
            setRecoveryCodes(response.data.recovery_codes);
            setSetupConfirmed(true);
        } catch (reason) { setError(message(reason)); }
        finally { setBusy(false); }
    }

    async function skipTwoFactorSetup(): Promise<void> {
        setBusy(true); setError('');
        try {
            await securityApi.skipSetup();
            setTwoFactorSetup(null);
        } catch (reason) { setError(message(reason)); }
        finally { setBusy(false); }
    }

    async function signOut(): Promise<void> {
        setBusy(true);
        try { await authApi.logout(); setUser(null); setPassword(''); setTwoFactorSetup(null); setRecoveryCodes([]); setSetupConfirmed(false); }
        catch (reason) { setError(message(reason)); }
        finally { setBusy(false); }
    }

    if (checking) return <main className="grid min-h-screen place-items-center bg-slate-50 text-sm text-slate-500" role="status">Checking your session…</main>;
    if (inviteToken && !user) return <InvitationPage token={inviteToken} onAccepted={(currentUser) => void acceptUser(currentUser)} />;
    if (challenge) return <CodeForm busy={busy} error={error} recoveryMode={recoveryMode} setRecoveryMode={setRecoveryMode} submit={verifyCode}/>;
    if (user && twoFactorSetup && !setupConfirmed) return <TwoFactorEnrollment busy={busy} error={error} setup={twoFactorSetup} skip={() => void skipTwoFactorSetup()} submit={confirmTwoFactor}/>;
    if (user && setupConfirmed) return <RecoveryCodes codes={recoveryCodes} continueToWorkspace={() => { setTwoFactorSetup(null); setSetupConfirmed(false); setRecoveryCodes([]); }} />;
    if (user) return <Workspace user={user} onSignOut={() => void signOut()}/>;
    return <LoginForm busy={busy} email={email} error={error} onEmail={setEmail} onPassword={setPassword} onSubmit={submitLogin} password={password}/>;
}

function LoginForm({ email, password, busy, error, onEmail, onPassword, onSubmit }: { email: string; password: string; busy: boolean; error: string; onEmail: (value: string) => void; onPassword: (value: string) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
    return <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-10 text-slate-900"><section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm"><Brand/><h1 className="mt-3 text-2xl font-semibold">Sign in to your workspace</h1><p className="mt-2 text-sm text-slate-600">Use your staff or organization account.</p><form className="mt-8 space-y-5" onSubmit={onSubmit}><label className="block text-sm font-medium">Email address<input autoComplete="email" className={`${inputClass} mt-2`} onChange={(event) => onEmail(event.target.value)} required type="email" value={email}/></label><label className="block text-sm font-medium">Password<input autoComplete="current-password" className={`${inputClass} mt-2`} onChange={(event) => onPassword(event.target.value)} required type="password" value={password}/></label><ErrorMessage error={error}/><button className={buttonClass} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button></form></section></main>;
}

function CodeForm({ busy, error, recoveryMode, setRecoveryMode, submit }: { busy: boolean; error: string; recoveryMode: boolean; setRecoveryMode: (value: boolean) => void; submit: (value: string) => void }) {
    const [value, setValue] = useState('');
    return <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-10"><section className="w-full max-w-md rounded-2xl border bg-white p-8 shadow-sm"><Brand/><h1 className="mt-3 text-2xl font-semibold">Two-factor verification</h1><p className="mt-2 text-sm text-slate-600">{recoveryMode ? 'Enter one of your unused recovery codes.' : 'Enter the six-digit code from your authenticator app.'}</p><form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); submit(value); }}><label className="block text-sm">{recoveryMode ? 'Recovery code' : 'Authenticator code'}<input autoComplete="one-time-code" className={`${inputClass} mt-1`} onChange={(event) => setValue(event.target.value)} required value={value}/></label><ErrorMessage error={error}/><button className={buttonClass} disabled={busy}>{busy ? 'Verifying…' : 'Verify and sign in'}</button></form><button className="mt-4 text-sm text-indigo-700 underline" onClick={() => { setRecoveryMode(!recoveryMode); setValue(''); }} type="button">{recoveryMode ? 'Use authenticator code' : 'Use a recovery code'}</button></section></main>;
}

function TwoFactorEnrollment({ setup, busy, error, skip, submit }: { setup: TwoFactorSetup; busy: boolean; error: string; skip: () => void; submit: (code: string) => void }) {
    const [code, setCode] = useState('');
    return <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-10"><section className="w-full max-w-xl rounded-2xl border bg-white p-8 shadow-sm"><Brand/><h1 className="mt-3 text-2xl font-semibold">Secure your Super Admin account</h1><p className="mt-2 text-sm text-slate-600">Scan this code with an authenticator app, then enter its six-digit code to finish setup.</p><div aria-label="Authenticator setup QR code" className="cf-auth-qr"><QRCode title="Authenticator setup QR code" value={setup.otpauth_uri}/></div><div className="mt-4 rounded-lg bg-slate-50 p-4"><p className="text-xs font-semibold uppercase text-slate-500">Can’t scan? Enter the setup key manually</p><code className="mt-2 block select-all font-mono">{setup.secret}</code></div><form className="mt-5 space-y-4" onSubmit={(event) => { event.preventDefault(); submit(code); }}><label className="block text-sm">Verification code<input autoComplete="one-time-code" className={`${inputClass} mt-1`} inputMode="numeric" maxLength={6} onChange={(event) => setCode(event.target.value)} required value={code}/></label><ErrorMessage error={error}/><button className={buttonClass} disabled={busy}>{busy ? 'Verifying…' : 'Enable two-factor authentication'}</button></form><p className="mt-5 text-xs text-slate-500">You can skip this for the current session. We’ll ask again the next time you sign in.</p><button className="cf-button cf-button--secondary cf-auth-submit mt-3" disabled={busy} onClick={skip} type="button">Skip for now</button></section></main>;
}

function RecoveryCodes({ codes, continueToWorkspace }: { codes: string[]; continueToWorkspace: () => void }) {
    return <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-10"><section className="w-full max-w-xl rounded-2xl border bg-white p-8 shadow-sm"><Brand/><h1 className="mt-3 text-2xl font-semibold">Save your recovery codes</h1><p className="mt-2 text-sm text-slate-600">Each code can be used once if you lose access to your authenticator. This list is shown only now.</p><ul className="my-5 grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-4 font-mono text-sm">{codes.map((code) => <li key={code}>{code}</li>)}</ul><button className={buttonClass} onClick={continueToWorkspace} type="button">I saved these codes</button></section></main>;
}

function InvitationPage({ token, onAccepted }: { token: string; onAccepted: (user: User) => void }) {
    const [name, setName] = useState('');
    const [password, setPassword] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const accept = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault(); setBusy(true); setError('');
        try {
            const response = await securityApi.acceptInvitation({ token, name, password, password_confirmation: confirmation });
            await prepareCsrfSession();
            const login = await securityApi.login(response.data.email, password);
            if ('two_factor_required' in login.data) throw new Error('Unexpected two-factor challenge for an organization account.');
            onAccepted(login.data);
        } catch (reason) { setError(message(reason)); }
        finally { setBusy(false); }
    };
    return <main className="flex min-h-screen items-center justify-center bg-slate-50 px-6 py-10"><section className="w-full max-w-md rounded-2xl border bg-white p-8 shadow-sm"><Brand/><h1 className="mt-3 text-2xl font-semibold">Accept organization invitation</h1><p className="mt-2 text-sm text-slate-600">Choose your name and a password to activate your account.</p><form className="mt-6 space-y-4" onSubmit={(event) => void accept(event)}><label className="block text-sm">Name<input autoComplete="name" className={`${inputClass} mt-1`} onChange={(event) => setName(event.target.value)} required value={name}/></label><label className="block text-sm">Password<input autoComplete="new-password" className={`${inputClass} mt-1`} minLength={8} onChange={(event) => setPassword(event.target.value)} required type="password" value={password}/></label><label className="block text-sm">Confirm password<input autoComplete="new-password" className={`${inputClass} mt-1`} onChange={(event) => setConfirmation(event.target.value)} required type="password" value={confirmation}/></label><ErrorMessage error={error}/><button className={buttonClass} disabled={busy}>{busy ? 'Accepting…' : 'Accept and sign in'}</button></form></section></main>;
}

function Brand() { return <p className="cf-auth-brand">Call Force AI</p>; }
function ErrorMessage({ error }: { error: string }) { return error ? <p className="cf-auth-error" role="alert">{error}</p> : null; }
function message(reason: unknown): string { return reason instanceof Error ? reason.message : 'The request could not be completed.'; }

const rootElement = document.getElementById('app');
if (rootElement) createRoot(rootElement).render(<App/>);
