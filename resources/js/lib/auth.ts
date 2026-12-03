import { api } from './api';
import type { User } from '../types/api';

export const authApi = {
    async currentUser(): Promise<User> {
        const response = await api.get<User>('/auth/me');

        return response.data;
    },
    async logout(): Promise<void> {
        await api.post<null>('/auth/logout');
    },
};
