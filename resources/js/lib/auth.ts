import { api, prepareCsrfSession } from './api';
import type { User } from '../types/api';

export const authApi = {
    async login(email: string, password: string): Promise<User> {
        await prepareCsrfSession();
        const response = await api.post<User>('/auth/login', { email, password });

        return response.data;
    },
    async currentUser(): Promise<User> {
        const response = await api.get<User>('/auth/me');

        return response.data;
    },
    async logout(): Promise<void> {
        await api.post<null>('/auth/logout');
    },
};
