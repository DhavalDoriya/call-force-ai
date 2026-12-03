import * as React from 'react';
import * as Common from '../../workspace/components';
import type { Package, Payment } from '../../types';
import { billingApi } from './api';
import type { Wallet, WalletTransaction } from '../../types/business';
import type { SectionProps } from '../../workspace/types';
import { useRequestSequence } from '../../shared/useRequestSequence';

export function WalletPage({ notify, organizationId }: SectionProps) {
    const [wallet, setWallet] = React.useState<Wallet | null>(null);
    const [transactions, setTransactions] = React.useState<WalletTransaction[]>([]);
    const [packages, setPackages] = React.useState<Package[]>([]);
    const [payments, setPayments] = React.useState<Payment[]>([]);
    const [error, setError] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const [refreshingPaymentId, setRefreshingPaymentId] = React.useState<string | null>(null);
    const [transactionPage, setTransactionPage] = React.useState(1);
    const [transactionLastPage, setTransactionLastPage] = React.useState(1);
    const [transactionPerPage, setTransactionPerPage] = React.useState(10);
    const [pendingPackage, setPendingPackage] = React.useState<Package | null>(null);
    const [historyTab, setHistoryTab] = React.useState<'transactions' | 'payments'>('transactions');
    const requests = useRequestSequence();

    const load = React.useCallback(async (page = transactionPage): Promise<void> => {
        const requestId = requests.begin();
        setBusy(true);
        setError('');

        try {
            const [walletResponse, transactionResponse, packageResponse, paymentResponse] = await Promise.all([
                billingApi.wallet(organizationId),
                billingApi.walletTransactions(page, organizationId, { per_page: transactionPerPage }),
                billingApi.availablePackages(),
                billingApi.payments(false, 1, organizationId),
            ]);

            if (!requests.isCurrent(requestId)) return;

            setWallet(walletResponse.data);
            setTransactions(transactionResponse.data);
            setTransactionPage(transactionResponse.meta?.current_page ?? page);
            setTransactionLastPage(transactionResponse.meta?.last_page ?? 1);
            setPackages(packageResponse.data);
            setPayments(paymentResponse.data);
        } catch (reason) {
            if (requests.isCurrent(requestId)) notify(Common.message(reason), true);
        } finally {
            if (requests.isCurrent(requestId)) setBusy(false);
        }
    }, [transactionPage, transactionPerPage, organizationId, notify, requests]);

    React.useEffect(() => {
        void load();
    }, [load]);

    const checkout = async (item: Package): Promise<void> => {
        setBusy(true);

        try {
            const idempotencyKey = crypto.randomUUID();
            const result = await billingApi.checkout(item.id, idempotencyKey, organizationId);
            notify('Checkout session created. Redirecting to Stripe test checkout.');
            window.location.assign(result.data.checkout_url);
        } catch (reason) {
            notify(Common.message(reason), true);
            setBusy(false);
        }
    };

    const refreshPayment = async (payment: Payment): Promise<void> => {
        setRefreshingPaymentId(payment.id);

        try {
            const response = await billingApi.refreshPendingPayment(payment.id);
            if (response.data.status === 'paid') {
                await load();
            } else {
                setPayments((current) => current.map((item) => item.id === payment.id ? response.data : item));
            }
            notify(response.data.status === 'paid'
                ? 'Payment confirmed. Wallet credits have been added.'
                : response.data.status === 'failed'
                    ? 'This checkout session expired. Start a new purchase if needed.'
                    : 'Payment is still pending. Check again in a moment.');
        } catch (reason) {
            notify(Common.message(reason), true);
        } finally {
            setRefreshingPaymentId(null);
        }
    };

    return <div className="cf-wallet-page">
        <Common.Heading title="Wallet & packages" icon="wallet" detail="Buy credits and review organization balances."/>
        <Common.ErrorText error={error}/>

        <section aria-label="Wallet balance summary" className="cf-wallet-summary">
            <article className="cf-wallet-balance">
                <span className="cf-wallet-eyebrow">Available balance</span>
                <strong>{wallet?.balance_credits ?? '—'}</strong>
                <span>credits ready to use</span>
            </article>
            <article className="cf-wallet-stat">
                <span className="cf-wallet-stat__icon"><Common.Icon name="payments" size={17}/></span>
                <div><span>Credits purchased</span><strong>{wallet?.credits_purchased ?? '—'}</strong></div>
            </article>
            <article className="cf-wallet-stat">
                <span className="cf-wallet-stat__icon"><Common.Icon name="finance" size={17}/></span>
                <div><span>Credits used</span><strong>{wallet?.credits_used ?? '—'}</strong></div>
            </article>
        </section>

        <section aria-labelledby="wallet-packages-title" className="cf-wallet-section">
            <div className="cf-wallet-section__heading">
                <div><h3 id="wallet-packages-title">Available packages</h3><p>Choose a credit bundle to continue using your voice agents.</p></div>
                <span>{packages.length} {packages.length === 1 ? 'package' : 'packages'}</span>
            </div>
            {packages.length > 0 ? <div className="cf-wallet-packages">
                {packages.map((item) => <article className="cf-package-card" key={item.id}>
                    <div className="cf-package-card__top"><div><h4>{item.name}</h4><p>{item.description || 'Credit package'}</p></div><span className="cf-package-card__credits"><Common.Icon name="packages" size={15}/>{new Intl.NumberFormat().format(item.credits)} credits</span></div>
                    <div className="cf-package-card__price"><strong>{Common.money(item.price_minor, item.currency)}</strong><span>one-time purchase</span></div>
                    <button className={`${Common.buttonClass} cf-package-card__buy`} disabled={busy} onClick={() => setPendingPackage(item)} type="button">Buy package</button>
                </article>)}
            </div> : <p className="cf-wallet-empty"><Common.Icon name="packages" size={18}/>No credit packages are currently available.</p>}
        </section>

        <div aria-label="Wallet history" className="cf-status-tabs cf-wallet-history-tabs" role="tablist">
            <button aria-controls="wallet-transactions-panel" aria-selected={historyTab === 'transactions'} id="wallet-transactions-tab" onClick={() => setHistoryTab('transactions')} role="tab" type="button"><Common.Icon name="wallet" size={16}/>Wallet transactions</button>
            <button aria-controls="wallet-payments-panel" aria-selected={historyTab === 'payments'} id="wallet-payments-tab" onClick={() => setHistoryTab('payments')} role="tab" type="button"><Common.Icon name="payments" size={16}/>Payment history</button>
        </div>

        {historyTab === 'transactions' ? <section aria-labelledby="wallet-transactions-tab" className="cf-wallet-section cf-wallet-history-panel" id="wallet-transactions-panel" role="tabpanel" tabIndex={0}>
            <div className="cf-wallet-section__heading"><div><h3>Wallet transactions</h3><p>Credit changes and the balance after each transaction.</p></div></div>
            <Common.DataTable busy={busy} empty={!transactions.length} headings={['Type', 'Credit change', 'Balance after', 'Date']}><>{transactions.map((transaction) => <tr key={transaction.id}><td>{transaction.type}</td><td>{transaction.credits_delta}</td><td>{transaction.balance_after}</td><td>{new Date(transaction.created_at).toLocaleString()}</td></tr>)}</></Common.DataTable>
            <Common.Pager page={transactionPage} lastPage={transactionLastPage} perPage={transactionPerPage} setPage={(nextPage) => void load(nextPage)} setPerPage={(size) => { setTransactionPerPage(size); setTransactionPage(1); }}/>
        </section> : <section aria-labelledby="wallet-payments-tab" className="cf-wallet-section cf-wallet-history-panel" id="wallet-payments-panel" role="tabpanel" tabIndex={0}>
            <div className="cf-wallet-section__heading"><div><h3>Payment history</h3><p>Package purchases and payment status.</p></div></div>
            <Common.DataTable busy={busy} empty={!payments.length} headings={['Package', 'Amount', 'Status', 'Date', 'Actions']}><>{payments.map((payment) => <tr key={payment.id}><td>{payment.package_name}</td><td>{Common.money(payment.amount_minor, payment.currency)}</td><td><Common.StatusBadge value={payment.status}/></td><td>{new Date(payment.created_at).toLocaleDateString()}</td><td>{payment.status === 'pending' ? <button className={Common.secondaryButton} disabled={refreshingPaymentId !== null} onClick={() => void refreshPayment(payment)} type="button">{refreshingPaymentId === payment.id ? 'Fetching…' : 'Fetch status'}</button> : '—'}</td></tr>)}</></Common.DataTable>
        </section>}

        <Common.ConfirmationDialog description={pendingPackage ? `Continue to checkout for ${pendingPackage.name} at ${Common.money(pendingPackage.price_minor, pendingPackage.currency)}?` : ''} onCancel={() => setPendingPackage(null)} onConfirm={() => { if (pendingPackage) void checkout(pendingPackage); setPendingPackage(null); }} open={Boolean(pendingPackage)} title="Confirm package purchase" confirmLabel="Continue to checkout" busy={busy}/>
    </div>;
}
