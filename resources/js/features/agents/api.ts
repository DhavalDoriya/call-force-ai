import { api } from '../../lib/api';
import type { Agent, AgentInput } from '../../types/business';
import type { ApiResponse, PaginatedResponse } from '../../types/api';
import { queryString, type Filters } from '../../shared/query';

export const agentApi = {
    list(filters: Filters = {}): Promise<PaginatedResponse<Agent>> {
        return api.getPage(`/admin/agents${queryString(filters)}`);
    },
    organizationAgents(organizationId?: string, filters: Filters = {}): Promise<PaginatedResponse<Agent>> {
        return api.getPage(`/organization/agents${queryString({ ...filters, organization_id: organizationId })}`);
    },
    save(input: AgentInput | Partial<AgentInput>, id?: string): Promise<ApiResponse<Agent>> {
        return id ? api.patch(`/admin/agents/${id}`, input) : api.post('/admin/agents', input);
    },
    remove(id: string): Promise<ApiResponse<null>> {
        return api.delete(`/admin/agents/${id}`);
    },
};
