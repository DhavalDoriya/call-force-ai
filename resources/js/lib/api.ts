import type { ApiErrorResponse, ApiResponse } from '../types/api';
import type { PaginatedResponse } from '../types/api';

export class ApiError extends Error {
    status: number;
    errors: Record<string, string[]>;

    constructor(message: string, status: number, errors: Record<string, string[]> = {}) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.errors = errors;
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorPayload(value: unknown): ApiErrorResponse {
    if (!isRecord(value)) {
        return {};
    }

    const errors = isRecord(value.errors)
        ? Object.fromEntries(Object.entries(value.errors).filter((entry): entry is [string, string[]] =>
            Array.isArray(entry[1]) && entry[1].every((message) => typeof message === 'string'),
        ))
        : undefined;

    return {
        message: typeof value.message === 'string' ? value.message : undefined,
        errors,
    };
}

function responsePayload<T>(value: unknown): ApiResponse<T> {
    if (!isRecord(value) || !Object.hasOwn(value, 'data')) {
        throw new ApiError('The server returned an unexpected response.', 502);
    }

    return {
        data: value.data as T,
        ...(isRecord(value.meta) ? { meta: value.meta as ApiResponse<T>['meta'] } : {}),
        ...(isRecord(value.links) ? { links: value.links as ApiResponse<T>['links'] } : {}),
    };
}

function isInteger(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value);
}

function paginatedResponse<T>(value: ApiResponse<T[]>): PaginatedResponse<T> {
    const meta = value.meta;
    if (!Array.isArray(value.data) || !meta
        || !isInteger(meta.current_page)
        || !isInteger(meta.last_page)
        || !isInteger(meta.per_page)
        || !isInteger(meta.total)) {
        throw new ApiError('The server returned an unexpected paginated response.', 502);
    }

    return {
        ...value,
        meta: {
            current_page: meta.current_page,
            last_page: meta.last_page,
            per_page: meta.per_page,
            total: meta.total,
        },
    };
}

function csrfToken(): string | undefined {
    const cookie = document.cookie
        .split('; ')
        .find((item) => item.startsWith('XSRF-TOKEN='));

    return cookie ? decodeURIComponent(cookie.slice('XSRF-TOKEN='.length)) : undefined;
}

export async function request<T>(path: string, init: RequestInit = {}): Promise<ApiResponse<T>> {
    const headers = new Headers(init.headers);
    headers.set('Accept', 'application/json');

    if (init.body && !(init.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
    }

    const token = csrfToken();
    if (token) {
        headers.set('X-XSRF-TOKEN', token);
    }

    const response = await fetch(`/api/v1${path}`, {
        ...init,
        headers,
        credentials: 'same-origin',
    });

    const payload: unknown = await response.json().catch(() => null);

    if (!response.ok) {
        const error = errorPayload(payload);
        throw new ApiError(
            error.message ?? 'The request could not be completed.',
            response.status,
            error.errors ?? {},
        );
    }

    return responsePayload<T>(payload);
}

export const api = {
    get<T>(path: string): Promise<ApiResponse<T>> {
        return request<T>(path);
    },
    getPage<T>(path: string): Promise<PaginatedResponse<T>> {
        return request<T[]>(path).then(paginatedResponse);
    },
    post<T>(path: string, body?: unknown): Promise<ApiResponse<T>> {
        return request<T>(path, {
            method: 'POST',
            body: body === undefined ? undefined : JSON.stringify(body),
        });
    },
    put<T>(path: string, body: unknown): Promise<ApiResponse<T>> {
        return request<T>(path, { method: 'PUT', body: JSON.stringify(body) });
    },
    patch<T>(path: string, body: unknown): Promise<ApiResponse<T>> {
        return request<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
    },
    delete<T = null>(path: string): Promise<ApiResponse<T>> {
        return request<T>(path, { method: 'DELETE' });
    },
    upload<T>(path: string, formData: FormData): Promise<ApiResponse<T>> {
        return request<T>(path, { method: 'POST', body: formData });
    },
    async download(path: string, filename: string): Promise<void> {
        const response = await fetch(`/api/v1${path}`, {
            credentials: 'same-origin',
            headers: { Accept: 'text/csv, application/octet-stream' },
        });

        if (!response.ok) {
            const payload = errorPayload(await response.json().catch(() => null));
            throw new ApiError(payload.message ?? 'The download could not be completed.', response.status, payload.errors ?? {});
        }

        const downloadUrl = URL.createObjectURL(await response.blob());
        const link = document.createElement('a');
        link.href = downloadUrl;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(downloadUrl);
    },
};

export async function prepareCsrfSession(): Promise<void> {
    const response = await fetch('/sanctum/csrf-cookie', {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
        throw new ApiError('Unable to start a secure session.', response.status);
    }
}
