import * as React from 'react';
import * as Common from '../../workspace/components';
import { billingApi } from './api';
import type { GatewayInput, GatewaySettings } from '../../types/business';
import type { SectionProps } from '../../workspace/types';

type GatewayForm = GatewayInput & { secret_key: string; webhook_secret: string };

export function GatewayPage({ notify }: SectionProps) {
    const [gateway, setGateway] = React.useState<GatewaySettings | null>(null);
    const [form, setForm] = React.useState<GatewayForm>({ provider: 'stripe', environment: 'test', publishable_key: '', secret_key: '', webhook_secret: '', is_active: false });
    const [error, setError] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const [testing, setTesting] = React.useState(false);
    const [confirmSave, setConfirmSave] = React.useState(false);
    const [testResult, setTestResult] = React.useState<{ success: boolean; message: string; accountName?: string } | null>(null);

    React.useEffect(() => {
        void billingApi.gateway().then((response) => {
            setGateway(response.data);
            if (response.data) {
                setForm({ provider: response.data.provider, environment: response.data.environment, publishable_key: response.data.publishable_key ?? '', secret_key: '', webhook_secret: '', is_active: response.data.is_active });
            }
        }).catch((reason) => setError(Common.message(reason)));
    }, []);

    const save = async () => {
        setBusy(true);
        setError('');
        try {
            const { secret_key, webhook_secret, ...settings } = form;
            const payload: GatewayInput = {
                ...settings,
                ...(secret_key !== '' ? { secret_key } : {}),
                ...(webhook_secret !== '' ? { webhook_secret } : {}),
            };
            const result = await billingApi.saveGateway(payload);
            setGateway(result.data);
            setForm({ ...form, secret_key: '', webhook_secret: '' });
            notify('Payment gateway settings saved.');
        } catch (reason) {
            notify(Common.message(reason), true);
        } finally {
            setBusy(false);
        }
    };

    const testConnection = async () => {
        setTesting(true);
        setError('');
        try {
            const response = await billingApi.testGateway({ provider: String(form.provider), secret_key: String(form.secret_key ?? '') });
            setTestResult({
                success: true,
                message: response.data.message,
                ...(response.data.account_name ? { accountName: response.data.account_name } : {}),
            });
        } catch (reason) {
            setTestResult({ success: false, message: Common.message(reason) });
        } finally {
            setTesting(false);
        }
    };

    return <>
        <Common.Heading title="Payment gateway" icon="gateway" detail="Update payment credentials and verify your Stripe connection."/>
        {gateway && <div className="cf-gateway-status"><Common.StatusBadge value={gateway.is_active ? 'active' : 'inactive'}/><span>{gateway.environment} environment</span><span>Publishable key: {gateway.key_last_four ? `•••• ${gateway.key_last_four}` : 'not set'}</span><span>Secret key: {gateway.has_secret_key ? 'saved' : 'not set'}</span><span>Webhook secret: {gateway.has_webhook_secret ? 'saved' : 'not set'}</span></div>}
        <Common.ErrorText error={error}/>
        <form className="cf-gateway-form" onSubmit={(event) => { event.preventDefault(); setConfirmSave(true); }}>
            <label className="text-sm">Provider<Common.Select className={`${Common.inputClass} mt-1`} onValueChange={(value) => setForm({ ...form, provider: value })} value={String(form.provider)}><option value="stripe">Stripe</option></Common.Select></label>
            <label className="text-sm">Environment<Common.Select className={`${Common.inputClass} mt-1`} onValueChange={(value) => setForm({ ...form, environment: value as GatewayInput['environment'] })} value={String(form.environment)}><option value="test">Test</option><option value="live">Live</option></Common.Select></label>
            <label className="text-sm">Publishable key<input autoComplete="off" className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, publishable_key: event.target.value })} placeholder="pk_test_…" type="text" value={String(form.publishable_key ?? '')}/></label>
            <label className="text-sm">Secret key<input autoComplete="new-password" className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, secret_key: event.target.value })} placeholder={gateway?.has_secret_key ? 'Saved securely — enter to replace' : 'sk_test_…'} type="password" value={String(form.secret_key ?? '')}/></label>
            <label className="text-sm">Webhook secret<input autoComplete="new-password" className={`${Common.inputClass} mt-1`} onChange={(event) => setForm({ ...form, webhook_secret: event.target.value })} placeholder={gateway?.has_webhook_secret ? 'Saved securely — enter to replace' : 'whsec_…'} type="password" value={String(form.webhook_secret ?? '')}/></label>
            <Common.ToggleSwitch checked={Boolean(form.is_active)} className="cf-gateway-enable" label="Use this gateway for new checkouts" onChange={(checked) => setForm({ ...form, is_active: checked })}/>
            <div className="cf-gateway-actions"><button className="cf-button cf-button--info" disabled={busy} type="submit"><Common.Icon name="check" size={16}/>{busy ? 'Saving…' : 'Update settings'}</button><button className={Common.secondaryButton} disabled={testing} onClick={() => void testConnection()} type="button"><Common.Icon name="gateway" size={16}/>{testing ? 'Testing…' : 'Test connection'}</button></div>
        </form>
        <Common.ConfirmationDialog description="Update the saved payment gateway settings? New checkout sessions will use the selected configuration when enabled." onCancel={() => setConfirmSave(false)} onConfirm={() => { setConfirmSave(false); void save(); }} open={confirmSave} title="Confirm gateway update" confirmLabel="Update settings" busy={busy}/>
        <Common.AccessibleDialog description="Result of testing the payment gateway connection." onClose={() => setTestResult(null)} open={testResult !== null} title={testResult?.success ? 'Connection successful' : 'Connection failed'}>
            {testResult && <div className="space-y-3">
                <p>{testResult.message}</p>
                {testResult.accountName && <p className="cf-profile-muted">Connected account: {testResult.accountName}</p>}
                <div className="cf-dialog__actions"><button className={Common.buttonClass} onClick={() => setTestResult(null)} type="button">Close</button></div>
            </div>}
        </Common.AccessibleDialog>
    </>;
}

