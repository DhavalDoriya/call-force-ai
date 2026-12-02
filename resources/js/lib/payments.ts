import { api } from './api';
import type { ApiResponse, Package, PaginatedResponse, Payment } from '../types';

export type CheckoutSession = {
    payment: Payment;
    checkout_url: string;
};

export type PaymentGatewaySettings = {
    provider: string;
    environment: 'test' | 'live';
    publishable_key: string | null;
    key_last_four: string | null;
    is_active: boolean;
    has_secret_key: boolean;
    has_webhook_secret: boolean;
};

export const paymentApi = {
    packages(): Promise<ApiResponse<Package[]>> {
        return api.get('/organization/packages');
    },
    checkout(organizationId: string, packageId: string, idempotencyKey: string): Promise<ApiResponse<CheckoutSession>> {
        return api.post('/organization/checkout-sessions', {
            organization_id: organizationId,
            package_id: packageId,
            idempotency_key: idempotencyKey,
        });
    },
    payments(): Promise<PaginatedResponse<Payment>> {
        return api.getPage<Payment>('/organization/payments');
    },
    updateGateway(input: {
        provider: string;
        environment: 'test' | 'live';
        secret_key?: string;
        webhook_secret?: string;
        publishable_key?: string;
        is_active: boolean;
    }): Promise<ApiResponse<PaymentGatewaySettings>> {
        return api.patch('/admin/payment-gateway', input);
    },
};
