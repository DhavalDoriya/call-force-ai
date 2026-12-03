import { api } from '../../lib/api';
import type { ApiResponse } from '../../types/api';
import type { DashboardSummary, FinanceSeriesPoint } from '../../types/business';
import { queryString, type Filters } from '../../shared/query';

export const dashboardApi = {
    summary(period: DashboardSummary['period']['key'] = '12m'): Promise<ApiResponse<DashboardSummary>> {
        return api.get(`/admin/dashboard/summary${queryString({ period })}`);
    },
    financeSeries(filters: Filters = {}): Promise<ApiResponse<FinanceSeriesPoint[]>> {
        return api.get(`/admin/dashboard/finance-series${queryString(filters)}`);
    },
};
