import { api } from '../../lib/api';
import type { ApiResponse, PaginatedResponse } from '../../types/api';
import type { FinanceCall, FinanceOrganization, FinancialAdjustment, FinancialAdjustmentInput } from '../../types/business';
import { queryString, type Filters } from '../../shared/query';

export const financeApi = {
    calls(filters: Filters = {}): Promise<PaginatedResponse<FinanceCall>> {
        return api.getPage(`/admin/finance/calls${queryString(filters)}`);
    },
    organizations(filters: Filters = {}): Promise<PaginatedResponse<FinanceOrganization>> {
        return api.getPage(`/admin/finance/organizations${queryString(filters)}`);
    },
    export(filters: Filters = {}): Promise<void> {
        return api.download(`/admin/finance/export${queryString(filters)}`, 'finance-calls.csv');
    },
    adjustments(page = 1, perPage = 10): Promise<PaginatedResponse<FinancialAdjustment>> {
        return api.getPage(`/admin/financial-adjustments${queryString({ page, per_page: perPage })}`);
    },
    createAdjustment(input: FinancialAdjustmentInput): Promise<ApiResponse<FinancialAdjustment>> {
        return api.post('/admin/financial-adjustments', input);
    },
};
