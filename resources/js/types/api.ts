export type ApiResponse<T> = {
    data: T;
    meta?: {
        current_page?: number;
        last_page?: number;
        per_page?: number;
        total?: number;
    };
    links?: {
        first?: string | null;
        last?: string | null;
        prev?: string | null;
        next?: string | null;
    };
};

export type ApiErrorResponse = {
    message?: string;
    errors?: Record<string, string[]>;
};

export type User = {
    id: string;
    name: string;
    email: string;
    account_type: 'staff' | 'organization';
    status: string;
    role: string;
    organizations?: Array<{ id: string; name: string; role: 'owner' | 'admin' | 'member' }>;
};

export type PaginatedResponse<T> = ApiResponse<T[]> & {
    meta: {
        current_page: number;
        last_page: number;
        per_page: number;
        total: number;
    };
};
