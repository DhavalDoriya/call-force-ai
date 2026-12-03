import { api } from '../../lib/api';
import type { ApiResponse, PaginatedResponse } from '../../types/api';
import type { Organization, OrganizationInput, OrganizationInvitation, OrganizationMember, OrganizationSummary } from '../../types/business';
import { queryString, type Filters } from '../../shared/query';

export const organizationApi = {
    list(filters: Filters = {}): Promise<PaginatedResponse<Organization>> {
        return api.getPage(`/admin/organizations${queryString(filters)}`);
    },
    show(id: string): Promise<ApiResponse<Organization>> {
        return api.get(`/admin/organizations/${id}`);
    },
    summary(id: string): Promise<ApiResponse<OrganizationSummary>> {
        return api.get(`/admin/organizations/${id}/summary`);
    },
    users(id: string): Promise<ApiResponse<{ members: OrganizationMember[]; invitations: OrganizationInvitation[] }>> {
        return api.get(`/admin/organizations/${id}/users`);
    },
    invite(id: string, email: string, role: 'admin' | 'member'): Promise<ApiResponse<{ invitation: OrganizationInvitation; accept_url: string }>> {
        return api.post(`/admin/organizations/${id}/users`, { email, role });
    },
    reissueInvitation(organizationId: string, invitationId: string): Promise<ApiResponse<{ invitation: OrganizationInvitation; accept_url: string }>> {
        return api.post(`/admin/organizations/${organizationId}/invitations/${invitationId}/reissue`);
    },
    revokeInvitation(organizationId: string, invitationId: string): Promise<ApiResponse<null>> {
        return api.delete(`/admin/organizations/${organizationId}/invitations/${invitationId}`);
    },
    removeMember(organizationId: string, userId: string): Promise<ApiResponse<null>> {
        return api.delete(`/admin/organizations/${organizationId}/users/${userId}`);
    },
    save(input: OrganizationInput | Partial<OrganizationInput>, id?: string): Promise<ApiResponse<Organization>> {
        return id ? api.patch(`/admin/organizations/${id}`, input) : api.post('/admin/organizations', input);
    },
    setStatus(id: string, action: 'activate' | 'deactivate'): Promise<ApiResponse<Organization>> {
        return api.post(`/admin/organizations/${id}/${action}`);
    },
    remove(id: string): Promise<ApiResponse<null>> {
        return api.delete(`/admin/organizations/${id}`);
    },
    bulkAction(action: 'activate' | 'deactivate' | 'delete', ids: string[]): Promise<ApiResponse<Array<{ id: string; success: boolean; message?: string }>>> {
        return api.post('/admin/organizations/bulk-actions', { action, ids, ...(action === 'delete' ? { confirmed: true } : {}) });
    },
    export(filters: Filters = {}): Promise<void> {
        return api.download(`/admin/organizations/export${queryString(filters)}`, 'organizations.csv');
    },
};
