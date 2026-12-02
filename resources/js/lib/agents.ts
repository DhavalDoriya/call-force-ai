import { api } from './api';
import type { Agent, ApiResponse, PaginatedResponse } from '../types';

export type AgentFilters = {
    organization_id?: string;
    status?: string;
    call_direction?: string;
    call_type?: string;
    search?: string;
    page?: number;
    per_page?: number;
};

function queryString(filters: AgentFilters): string {
    const parameters = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== '') parameters.set(key, String(value));
    });
    const query = parameters.toString();
    return query ? `?${query}` : '';
}

export const agentApi = {
    list(filters: AgentFilters = {}): Promise<PaginatedResponse<Agent>> {
        return api.getPage<Agent>(`/admin/agents${queryString(filters)}`);
    },
    create(input: Partial<Agent> & { code: string }): Promise<ApiResponse<Agent>> {
        return api.post('/admin/agents', input);
    },
    update(id: string, input: Partial<Agent>): Promise<ApiResponse<Agent>> {
        return api.patch(`/admin/agents/${id}`, input);
    },
    remove(id: string): Promise<ApiResponse<null>> {
        return api.delete(`/admin/agents/${id}`);
    },
};
