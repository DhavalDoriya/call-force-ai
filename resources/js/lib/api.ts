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

    const payload = (await response.json().catch(() => ({}))) as ApiResponse<T> & ApiErrorResponse;

    if (!response.ok) {
        throw new ApiError(
            payload.message ?? 'The request could not be completed.',
            response.status,
            payload.errors ?? {},
        );
    }

    return payload;
}

export const api = {
    get<T>(path: string): Promise<ApiResponse<T>> {
        return request<T>(path);
    },
    getPage<T>(path: string): Promise<PaginatedResponse<T>> {
        return request<T[]>(path) as Promise<PaginatedResponse<T>>;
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
            const payload = (await response.json().catch(() => ({}))) as ApiErrorResponse;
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
