import { api } from './api';
import type { Agent, ApiResponse, Organization, Package, PaginatedResponse, Payment } from '../types';
import type { Campaign, DashboardSummary, FinanceCall } from './console';

export type Filters = Record<string, string | number | boolean | undefined>;
export type FinanceSummary = { revenue_minor: number; cost_minor: number; profit_minor: number };
export type FinanceOrganization = FinanceSummary & { organization_id: string; organization_name: string; margin_percent: number | null };
export type FinanceSeriesPoint = FinanceSummary & { month: string };
export type FinancialAdjustment = {
    id: string;
    organization?: { id: string; name: string };
    target_type: string;
    target_id: string;
    adjustment_type: string;
    reverses_adjustment_id: string | null;
    currency: string;
    credits_delta: number;
    revenue_delta_minor: number;
    cost_delta_minor: number;
    profit_delta_minor: number;
    reason: string;
    created_at: string;
};
export type Wallet = { balance_credits: number; credits_purchased: number; credits_used: number };
export type WalletTransaction = { id: string; type: string; credits_delta: number; balance_after: number; created_at: string };
export type PhoneNumber = { id: string; phone_e164: string; label: string | null; direction: string; status: string };
export type CampaignContact = { id: string; phone_e164: string; name: string | null; status: string; attempts: number; duration_seconds: number; last_failure_reason: string | null; last_attempt_at: string | null; completed_at: string | null };
export type CampaignActivityEvent = {
    id: string;
    type: 'campaign_started' | 'dialing_started' | 'outcome_recorded';
    occurred_at: string;
    contact_id: string | null;
    contact_name: string | null;
    phone_e164: string | null;
    attempt: number | null;
    outcome: string | null;
};
export type CampaignDetail = Campaign & { description: string | null; outbound_number: string | null; import_summary?: { accepted_count?: number; rejected_count?: number; rejected_rows?: Array<{ row: number; phone: string | null; reason: string }> } };
export type GatewaySettings = { provider: string; environment: 'test' | 'live'; publishable_key: string | null; key_last_four: string | null; is_active: boolean; has_secret_key: boolean; has_webhook_secret: boolean };
export type OrganizationSummary = { organization: Organization; agents: Agent[]; wallet: { balance_credits: number; transactions: WalletTransaction[] } | null };
export type CampaignProgress = {
    total: number;
    by_status: Record<string, number>;
    active_contacts: Array<Pick<CampaignContact, 'id' | 'phone_e164' | 'name' | 'status' | 'attempts' | 'last_attempt_at'>>;
    recent_activity: CampaignActivityEvent[];
};
export type CampaignImportResult = { accepted_count: number; rejected_count: number; rejected_rows: Array<{ row: number; phone: string | null; reason: string }> };
export type OrganizationMember = { id: string; name: string; email: string; role: string; status: string; membership_status: string };
export type OrganizationInvitation = { id: string; email: string; role: string; expires_at: string; created_at: string };
export type AuditLogEntry = { id: string; action: string; entity_type: string; entity_id: string | null; old_values: Record<string, unknown> | null; new_values: Record<string, unknown> | null; ip_address: string | null; created_at: string; user: { id: string; name: string; email: string } | null };

function query(filters: Filters): string {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== '') params.set(key, String(value));
    });
    const encoded = params.toString();
    return encoded ? `?${encoded}` : '';
}

export const workspaceApi = {
    dashboard(): Promise<ApiResponse<DashboardSummary>> { return api.get('/admin/dashboard/summary'); },
    financeSeries(filters: Filters = {}): Promise<ApiResponse<FinanceSeriesPoint[]>> { return api.get(`/admin/dashboard/finance-series${query(filters)}`); },
    organizations(filters: Filters = {}): Promise<PaginatedResponse<Organization>> { return api.getPage(`/admin/organizations${query(filters)}`); },
    organization(id: string): Promise<ApiResponse<Organization>> { return api.get(`/admin/organizations/${id}`); },
    organizationSummary(id: string): Promise<ApiResponse<OrganizationSummary>> { return api.get(`/admin/organizations/${id}/summary`); },
    organizationUsers(id: string): Promise<ApiResponse<{ members: OrganizationMember[]; invitations: OrganizationInvitation[] }>> { return api.get(`/admin/organizations/${id}/users`); },
    inviteOrganizationUser(id: string, email: string, role: 'admin' | 'member'): Promise<ApiResponse<{ invitation: OrganizationInvitation; accept_url: string }>> { return api.post(`/admin/organizations/${id}/users`, { email, role }); },
    reissueInvitation(organizationId: string, invitationId: string): Promise<ApiResponse<{ invitation: OrganizationInvitation; accept_url: string }>> { return api.post(`/admin/organizations/${organizationId}/invitations/${invitationId}/reissue`); },
    revokeInvitation(organizationId: string, invitationId: string): Promise<ApiResponse<null>> { return api.delete(`/admin/organizations/${organizationId}/invitations/${invitationId}`); },
    removeOrganizationMember(organizationId: string, userId: string): Promise<ApiResponse<null>> { return api.delete(`/admin/organizations/${organizationId}/users/${userId}`); },
    saveOrganization(input: Record<string, unknown>, id?: string): Promise<ApiResponse<Organization>> { return id ? api.patch(`/admin/organizations/${id}`, input) : api.post('/admin/organizations', input); },
    organizationAction(id: string, action: 'activate' | 'deactivate'): Promise<ApiResponse<Organization>> { return api.post(`/admin/organizations/${id}/${action}`); },
    deleteOrganization(id: string): Promise<ApiResponse<null>> { return api.delete(`/admin/organizations/${id}`); },
    bulkOrganizations(action: 'activate' | 'deactivate' | 'delete', ids: string[]): Promise<ApiResponse<Array<{ id: string; success: boolean; message?: string }>>> { return api.post('/admin/organizations/bulk-actions', { action, ids, ...(action === 'delete' ? { confirmed: true } : {}) }); },
    exportOrganizations(filters: Filters = {}): Promise<void> { return api.download(`/admin/organizations/export${query(filters)}`, 'organizations.csv'); },
    auditLogs(filters: Filters = {}): Promise<PaginatedResponse<AuditLogEntry>> { return api.getPage(`/admin/audit-logs${query(filters)}`); },
    agents(filters: Filters = {}): Promise<PaginatedResponse<Agent>> { return api.getPage(`/admin/agents${query(filters)}`); },
    organizationAgents(organizationId?: string, filters: Filters = {}): Promise<PaginatedResponse<Agent>> { return api.getPage(`/organization/agents${query({ ...filters, organization_id: organizationId })}`); },
    saveAgent(input: Record<string, unknown>, id?: string): Promise<ApiResponse<Agent>> { return id ? api.patch(`/admin/agents/${id}`, input) : api.post('/admin/agents', input); },
    deleteAgent(id: string): Promise<ApiResponse<null>> { return api.delete(`/admin/agents/${id}`); },
    packages(admin = false, filters: Filters = {}): Promise<PaginatedResponse<Package>> { return api.getPage(`${admin ? '/admin/packages' : '/organization/packages'}${query(filters)}`); },
    savePackage(input: Record<string, unknown>, id?: string): Promise<ApiResponse<Package>> { return id ? api.patch(`/admin/packages/${id}`, input) : api.post('/admin/packages', input); },
    deletePackage(id: string): Promise<ApiResponse<null>> { return api.delete(`/admin/packages/${id}`); },
    payments(admin = false, page = 1, organizationId?: string, filters: Filters = {}): Promise<PaginatedResponse<Payment>> { return api.getPage(`${admin ? '/admin/payments' : '/organization/payments'}${query({ ...filters, page, organization_id: organizationId })}`); },
    exportPayments(filters: Filters = {}): Promise<void> { return api.download(`/admin/payments/export${query(filters)}`, 'payments.csv'); },
    checkout(packageId: string, idempotencyKey: string, organizationId?: string): Promise<ApiResponse<{ payment: Payment; checkout_url: string }>> { return api.post('/organization/checkout-sessions', { package_id: packageId, idempotency_key: idempotencyKey, organization_id: organizationId }); },
    gateway(): Promise<ApiResponse<GatewaySettings>> { return api.get('/admin/payment-gateway'); },
    saveGateway(input: Record<string, unknown>): Promise<ApiResponse<GatewaySettings>> { return api.patch('/admin/payment-gateway', input); },
    testGateway(input: { provider: string; secret_key?: string }): Promise<ApiResponse<{ message: string; account_name?: string }>> { return api.post('/admin/payment-gateway/test', input); },
    financeCalls(filters: Filters = {}): Promise<PaginatedResponse<FinanceCall>> { return api.getPage(`/admin/finance/calls${query(filters)}`); },
    financeOrganizations(filters: Filters = {}): Promise<PaginatedResponse<FinanceOrganization>> { return api.getPage(`/admin/finance/organizations${query(filters)}`); },
    exportFinance(filters: Filters = {}): Promise<void> { return api.download(`/admin/finance/export${query(filters)}`, 'finance-calls.csv'); },
    financialAdjustments(page = 1, perPage = 10): Promise<PaginatedResponse<FinancialAdjustment>> { return api.getPage(`/admin/financial-adjustments${query({ page, per_page: perPage })}`); },
    createFinancialAdjustment(input: Record<string, unknown>): Promise<ApiResponse<FinancialAdjustment>> { return api.post('/admin/financial-adjustments', input); },
    campaigns(admin = false, filters: Filters = {}): Promise<PaginatedResponse<Campaign>> { return api.getPage(`${admin ? '/admin' : '/organization'}/campaigns${query(filters)}`); },
    campaign(id: string, admin = false): Promise<ApiResponse<CampaignDetail>> { return api.get(`${admin ? '/admin' : '/organization'}/campaigns/${id}`); },
    campaignProgress(id: string, admin = false): Promise<ApiResponse<CampaignProgress>> { return api.get(`${admin ? '/admin' : '/organization'}/campaigns/${id}/progress`); },
    campaignContacts(id: string, admin = false, filters: Filters = {}): Promise<PaginatedResponse<CampaignContact>> { return api.getPage(`${admin ? '/admin' : '/organization'}/campaigns/${id}/contacts${query(filters)}`); },
    saveCampaign(input: Record<string, unknown>): Promise<ApiResponse<CampaignDetail>> { return api.post('/organization/campaigns', input); },
    campaignAction(id: string, action: 'start' | 'pause' | 'resume' | 'stop', admin = false): Promise<ApiResponse<unknown>> { return api.post(`${admin ? '/admin' : '/organization'}/campaigns/${id}/${action}`); },
    importContacts(id: string, file: File): Promise<ApiResponse<CampaignImportResult>> { const form = new FormData(); form.append('file', file); return api.upload(`/organization/campaigns/${id}/contacts/import`, form); },
    phoneNumbers(organizationId?: string, filters: Filters = {}): Promise<PaginatedResponse<PhoneNumber>> { return api.getPage(`/organization/phone-numbers${query({ ...filters, organization_id: organizationId })}`); },
    wallet(organizationId?: string): Promise<ApiResponse<Wallet>> { return api.get(`/organization/wallet${query({ organization_id: organizationId })}`); },
    walletTransactions(page = 1, organizationId?: string, filters: Filters = {}): Promise<PaginatedResponse<WalletTransaction>> { return api.getPage(`/organization/wallet/transactions${query({ ...filters, page, organization_id: organizationId })}`); },
    async exportCampaign(id: string, admin = false): Promise<void> { await api.download(`${admin ? '/admin' : '/organization'}/campaigns/${id}/report`, `campaign-${id}.csv`); },
};
