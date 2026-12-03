import { api } from '../../lib/api';
import type { ApiResponse, PaginatedResponse } from '../../types/api';
import type { Campaign, CampaignContact, CampaignDetail, CampaignImportResult, CampaignProgress, PhoneNumber } from '../../types/business';
import { queryString, type Filters } from '../../shared/query';

export const campaignApi = {
    list(admin = false, filters: Filters = {}): Promise<PaginatedResponse<Campaign>> {
        return api.getPage(`${admin ? '/admin' : '/organization'}/campaigns${queryString(filters)}`);
    },
    show(id: string, admin = false): Promise<ApiResponse<CampaignDetail>> {
        return api.get(`${admin ? '/admin' : '/organization'}/campaigns/${id}`);
    },
    progress(id: string, admin = false): Promise<ApiResponse<CampaignProgress>> {
        return api.get(`${admin ? '/admin' : '/organization'}/campaigns/${id}/progress`);
    },
    contacts(id: string, admin = false, filters: Filters = {}): Promise<PaginatedResponse<CampaignContact>> {
        return api.getPage(`${admin ? '/admin' : '/organization'}/campaigns/${id}/contacts${queryString(filters)}`);
    },
    create(input: { name: string; description?: string; agent_id: string; outbound_number_id: string; organization_id?: string }): Promise<ApiResponse<CampaignDetail>> {
        return api.post('/organization/campaigns', input);
    },
    action(id: string, action: 'start' | 'pause' | 'resume' | 'stop', admin = false): Promise<ApiResponse<unknown>> {
        return api.post(`${admin ? '/admin' : '/organization'}/campaigns/${id}/${action}`);
    },
    importContacts(id: string, file: File): Promise<ApiResponse<CampaignImportResult>> {
        const form = new FormData();
        form.append('file', file);

        return api.upload(`/organization/campaigns/${id}/contacts/import`, form);
    },
    phoneNumbers(organizationId?: string, filters: Filters = {}): Promise<PaginatedResponse<PhoneNumber>> {
        return api.getPage(`/organization/phone-numbers${queryString({ ...filters, organization_id: organizationId })}`);
    },
    export(id: string, admin = false): Promise<void> {
        return api.download(`${admin ? '/admin' : '/organization'}/campaigns/${id}/report`, `campaign-${id}.csv`);
    },
};
