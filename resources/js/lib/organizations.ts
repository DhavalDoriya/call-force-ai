import { api } from './api';
import type { Organization, PaginatedResponse, ApiResponse } from '../types';

export type OrganizationFilters = {
    search?: string;
    status?: string;
    created_from?: string;
    created_to?: string;
    sms_enabled?: boolean;
    call_transfer_enabled?: boolean;
    caller_memory_enabled?: boolean;
    page?: number;
    per_page?: number;
};

function queryString(filters: OrganizationFilters): string {
    const parameters = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== '') parameters.set(key, String(value));
    });
    const query = parameters.toString();
    return query ? `?${query}` : '';
}

export const organizationApi = {
    list(filters: OrganizationFilters = {}): Promise<PaginatedResponse<Organization>> {
        return api.getPage<Organization>(`/admin/organizations${queryString(filters)}`);
    },
    create(input: Partial<Organization>): Promise<ApiResponse<Organization>> {
        return api.post('/admin/organizations', input);
    },
    update(id: string, input: Partial<Organization>): Promise<ApiResponse<Organization>> {
        return api.patch(`/admin/organizations/${id}`, input);
    },
    remove(id: string): Promise<ApiResponse<null>> {
        return api.delete(`/admin/organizations/${id}`);
    },
    activate(id: string): Promise<ApiResponse<Organization>> {
        return api.post(`/admin/organizations/${id}/activate`);
    },
    deactivate(id: string): Promise<ApiResponse<Organization>> {
        return api.post(`/admin/organizations/${id}/deactivate`);
    },
    export(filters: OrganizationFilters = {}): Promise<void> {
        return api.download(`/admin/organizations/export${queryString(filters)}`, 'organizations.csv');
    },
};
