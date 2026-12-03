import { api } from '../../lib/api';
import type { ApiResponse, PaginatedResponse } from '../../types/api';
import type { GatewayInput, GatewaySettings, Package, PackageInput, Payment, Wallet, WalletTransaction } from '../../types/business';
import { queryString, type Filters } from '../../shared/query';

export const billingApi = {
    packages(admin = false, filters: Filters = {}): Promise<PaginatedResponse<Package>> {
        return api.getPage(`${admin ? '/admin' : '/organization'}/packages${queryString(filters)}`);
    },
    availablePackages(): Promise<ApiResponse<Package[]>> {
        return api.get('/organization/packages');
    },
    savePackage(input: PackageInput | Partial<PackageInput>, id?: string): Promise<ApiResponse<Package>> {
        return id ? api.patch(`/admin/packages/${id}`, input) : api.post('/admin/packages', input);
    },
    deletePackage(id: string): Promise<ApiResponse<null>> {
        return api.delete(`/admin/packages/${id}`);
    },
    payments(admin = false, page = 1, organizationId?: string, filters: Filters = {}): Promise<PaginatedResponse<Payment>> {
        return api.getPage(`${admin ? '/admin' : '/organization'}/payments${queryString({ ...filters, page, organization_id: organizationId })}`);
    },
    refreshPendingPayment(id: string): Promise<ApiResponse<Payment>> {
        return api.post(`/organization/payments/${id}/refresh`);
    },
    exportPayments(filters: Filters = {}): Promise<void> {
        return api.download(`/admin/payments/export${queryString(filters)}`, 'payments.csv');
    },
    checkout(packageId: string, idempotencyKey: string, organizationId?: string): Promise<ApiResponse<{ payment: Payment; checkout_url: string }>> {
        return api.post('/organization/checkout-sessions', { package_id: packageId, idempotency_key: idempotencyKey, organization_id: organizationId });
    },
    gateway(): Promise<ApiResponse<GatewaySettings>> {
        return api.get('/admin/payment-gateway');
    },
    saveGateway(input: GatewayInput): Promise<ApiResponse<GatewaySettings>> {
        return api.patch('/admin/payment-gateway', input);
    },
    testGateway(input: { provider: string; secret_key?: string }): Promise<ApiResponse<{ message: string; account_name?: string }>> {
        return api.post('/admin/payment-gateway/test', input);
    },
    wallet(organizationId?: string): Promise<ApiResponse<Wallet>> {
        return api.get(`/organization/wallet${queryString({ organization_id: organizationId })}`);
    },
    walletTransactions(page = 1, organizationId?: string, filters: Filters = {}): Promise<PaginatedResponse<WalletTransaction>> {
        return api.getPage(`/organization/wallet/transactions${queryString({ ...filters, page, organization_id: organizationId })}`);
    },
};
