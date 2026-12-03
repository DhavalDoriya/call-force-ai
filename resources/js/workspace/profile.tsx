import * as React from 'react';
import QRCode from 'react-qr-code';
import { securityApi, type TwoFactorSetup, type TwoFactorStatus } from '../lib/security';
import * as Common from './components';
import type { SectionProps } from './types';

export function ProfilePage({ user, notify }: SectionProps) {
    const canManageTwoFactor = user.account_type === 'staff' && user.role === 'super_admin';
    const [twoFactorStatus, setTwoFactorStatus] = React.useState<TwoFactorStatus | null>(null);
    const [setup, setSetup] = React.useState<TwoFactorSetup | null>(null);
    const [recoveryCodes, setRecoveryCodes] = React.useState<string[]>([]);
    const [verificationCode, setVerificationCode] = React.useState('');
    const [disableOpen, setDisableOpen] = React.useState(false);
    const [disablePassword, setDisablePassword] = React.useState('');
    const [disableCode, setDisableCode] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const [statusLoading, setStatusLoading] = React.useState(canManageTwoFactor);
    const [error, setError] = React.useState('');

    React.useEffect(() => {
        if (!canManageTwoFactor) {
            return;
        }

        let mounted = true;
        setStatusLoading(true);
        void securityApi.status()
            .then((response) => {
                if (mounted) setTwoFactorStatus(response.data);
            })
            .catch((reason: unknown) => {
                if (mounted) setError(Common.message(reason));
            })
            .finally(() => {
                if (mounted) setStatusLoading(false);
            });

        return () => { mounted = false; };
    }, [canManageTwoFactor]);

    const beginSetup = async (): Promise<void> => {
        setBusy(true);
        setError('');
        setRecoveryCodes([]);

        try {
            const response = await securityApi.setup();
            setSetup(response.data);
            setVerificationCode('');
        } catch (reason) {
            setError(Common.message(reason));
        } finally {
            setBusy(false);
        }
    };

    const confirmSetup = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
        event.preventDefault();
        setBusy(true);
        setError('');

        try {
            const response = await securityApi.confirm(verificationCode);
            setTwoFactorStatus({ enabled: response.data.enabled, confirmed_at: new Date().toISOString(), setup_skipped: false });
            setSetup(null);
            setRecoveryCodes(response.data.recovery_codes);
            setVerificationCode('');
            notify('Two-factor authentication enabled. Save your recovery codes.');
        } catch (reason) {
            setError(Common.message(reason));
        } finally {
            setBusy(false);
        }
    };

    const disableTwoFactor = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
        event.preventDefault();
        setBusy(true);
        setError('');

        try {
            await securityApi.disable({ password: disablePassword, code: disableCode });
            setTwoFactorStatus({ enabled: false, confirmed_at: null, setup_skipped: false });
            setRecoveryCodes([]);
            setDisableOpen(false);
            setDisablePassword('');
            setDisableCode('');
            notify('Two-factor authentication disabled.');
        } catch (reason) {
            setError(Common.message(reason));
        } finally {
            setBusy(false);
        }
    };

    return <>
        <Common.Heading title="Profile" icon="profile" detail="Your account details and sign-in security settings."/>
        <Common.ErrorText error={disableOpen ? '' : error}/>
        <div className="cf-profile-grid">
            <section aria-labelledby="profile-details-heading" className="cf-profile-card">
                <p className="cf-profile-card__eyebrow">Account</p>
                <h3 id="profile-details-heading">Your details</h3>
                <dl className="cf-profile-details">
                    <div><dt>Account ID</dt><dd>{user.id}</dd></div>
                    <div><dt>Name</dt><dd>{user.name}</dd></div>
                    <div><dt>Email</dt><dd>{user.email}</dd></div>
                    <div><dt>Account type</dt><dd>{user.account_type === 'staff' ? 'Staff' : 'Organization'}</dd></div>
                    <div><dt>Role</dt><dd>{user.role.replaceAll('_', ' ')}</dd></div>
                    <div><dt>Status</dt><dd>{user.status}</dd></div>
                    {user.organizations && user.organizations.length > 0 && <div className="cf-profile-details__organizations"><dt>Organizations</dt><dd><ul>{user.organizations.map((organization) => <li key={organization.id}>{organization.name}<span>{organization.role}</span></li>)}</ul></dd></div>}
                </dl>
            </section>

            <section aria-labelledby="profile-security-heading" className="cf-profile-card">
                <p className="cf-profile-card__eyebrow">Security</p>
                <h3 id="profile-security-heading">Two-factor authentication</h3>
                {canManageTwoFactor ? <>
                    {statusLoading ? <p role="status"><span className="cf-spinner"/>Checking security status…</p> : twoFactorStatus === null ? <p className="cf-profile-muted">Security status could not be loaded. Refresh the page to try again.</p> : twoFactorStatus.enabled ? <>
                        <p className="cf-profile-security-state is-enabled"><Common.Icon name="check" size={17}/>Two-factor authentication is enabled.</p>
                        {twoFactorStatus.confirmed_at && <p className="cf-profile-muted">Enabled {new Date(twoFactorStatus.confirmed_at).toLocaleDateString()}.</p>}
                        {!disableOpen && <button className={Common.secondaryButton} disabled={busy} onClick={() => setDisableOpen(true)} type="button">Disable two-factor authentication</button>}
                    </> : <>
                        <p className="cf-profile-muted">Add an authenticator app to require a verification code whenever you sign in. Setup is optional and can be managed here.</p>
                        {!setup && <button className={Common.buttonClass} disabled={busy || twoFactorStatus === null} onClick={() => void beginSetup()} type="button">{busy ? 'Starting setup…' : 'Set up two-factor authentication'}</button>}
                    </>}

                    {setup && <div className="cf-profile-totp-setup">
                        <p>Scan the QR code with your authenticator app, then enter its six-digit code.</p>
                        <div aria-label="Authenticator setup QR code" className="cf-auth-qr"><QRCode title="Authenticator setup QR code" value={setup.otpauth_uri}/></div>
                        <div className="cf-auth-secret"><p>Or enter this setup key manually</p><code>{setup.secret}</code></div>
                        <form onSubmit={(event) => void confirmSetup(event)}>
                            <label>Authenticator code<input autoComplete="one-time-code" className={Common.inputClass} inputMode="numeric" maxLength={6} onChange={(event) => setVerificationCode(event.target.value)} required value={verificationCode}/></label>
                            <div className="cf-dialog__actions"><button className={Common.secondaryButton} disabled={busy} onClick={() => setSetup(null)} type="button">Cancel setup</button><button className={Common.buttonClass} disabled={busy}>{busy ? 'Verifying…' : 'Enable two-factor authentication'}</button></div>
                        </form>
                    </div>}

                    {recoveryCodes.length > 0 && <div className="cf-profile-recovery">
                        <h4>Save your recovery codes</h4>
                        <p>Each code works once. This list is shown only now. Keep it somewhere safe.</p>
                        <ul>{recoveryCodes.map((code) => <li key={code}>{code}</li>)}</ul>
                        <button className={Common.buttonClass} onClick={() => setRecoveryCodes([])} type="button">I saved these codes</button>
                    </div>}

                    <Common.AccessibleDialog description="Disabling two-factor authentication removes the sign-in code requirement for this account." onClose={() => { setDisableOpen(false); setError(''); }} open={disableOpen} title="Disable two-factor authentication">
                        <form className="cf-profile-disable-form" onSubmit={(event) => void disableTwoFactor(event)}>
                            <Common.ErrorText error={error}/>
                            <label>Password<input autoComplete="current-password" className={Common.inputClass} onChange={(event) => setDisablePassword(event.target.value)} required type="password" value={disablePassword}/></label>
                            <label>Authenticator code<input autoComplete="one-time-code" className={Common.inputClass} inputMode="numeric" maxLength={6} onChange={(event) => setDisableCode(event.target.value)} required value={disableCode}/></label>
                            <div className="cf-dialog__actions"><button className={Common.secondaryButton} disabled={busy} onClick={() => { setDisableOpen(false); setError(''); }} type="button">Cancel</button><button className="cf-button cf-dialog__danger" disabled={busy}>{busy ? 'Disabling…' : 'Disable two-factor authentication'}</button></div>
                        </form>
                    </Common.AccessibleDialog>
                </> : <p className="cf-profile-muted">Two-factor authentication settings are not available for this account.</p>}
            </section>
        </div>
    </>;
}
