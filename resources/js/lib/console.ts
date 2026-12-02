import { api } from './api';
import type { ApiResponse, PaginatedResponse } from '../types';

export type DashboardSummary = {
    organizations: { active: number; inactive: number; suspended: number };
    active_agents: number;
    calls_this_month: number;
    finance_this_month?: { revenue_minor: number; cost_minor: number; profit_minor: number };
};

export type Campaign = {
    id: string;
    organization_id: string;
    organization?: { id: string; name: string };
    agent?: { id: string; name: string };
    name: string;
    status: string;
    contact_count: number;
    import_summary?: { accepted_count?: number; rejected_count?: number };
};

export type FinanceCall = {
    entry_id: string;
    call_id: string;
    organization: { id: string; name: string };
    agent: { id: string; name: string };
    status: string;
    currency: string;
    revenue_minor: number;
    cost_minor: number;
    profit_minor: number;
    occurred_at: string;
};

export const consoleApi = {
    summary(): Promise<ApiResponse<DashboardSummary>> {
        return api.get('/admin/dashboard/summary');
    },
    campaigns(organization = false): Promise<PaginatedResponse<Campaign>> {
        return api.getPage(organization ? '/organization/campaigns' : '/admin/campaigns');
    },
    financeCalls(): Promise<PaginatedResponse<FinanceCall>> {
        return api.getPage('/admin/finance/calls');
    },
    campaignAction(id: string, action: 'start' | 'pause' | 'resume' | 'stop', organization = false): Promise<ApiResponse<unknown>> {
        return api.post(`${organization ? '/organization' : '/admin'}/campaigns/${id}/${action}`);
    },
    importContacts(id: string, file: File, organization = false): Promise<ApiResponse<{ accepted_count: number; rejected_count: number }>> {
        const form = new FormData();
        form.append('file', file);
        return api.upload(`${organization ? '/organization' : '/admin'}/campaigns/${id}/contacts/import`, form);
    },
};
