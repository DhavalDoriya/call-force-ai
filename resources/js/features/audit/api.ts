import { api } from '../../lib/api';
import type { ApiResponse, PaginatedResponse } from '../../types/api';
import type { AuditLogEntry } from '../../types/business';
import { queryString, type Filters } from '../../shared/query';

export const auditApi = {
    list(filters: Filters = {}): Promise<PaginatedResponse<AuditLogEntry>> {
        return api.getPage(`/admin/audit-logs${queryString(filters)}`);
    },
};

export type { ApiResponse };
