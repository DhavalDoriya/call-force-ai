import { api } from './api';
import type { ApiResponse, User } from '../types/api';

export type LoginResult = User | { two_factor_required: true };
export type TwoFactorStatus = { enabled: boolean; confirmed_at: string | null; setup_skipped: boolean };
export type TwoFactorSetup = { secret: string; otpauth_uri: string };
export type TwoFactorConfirmation = { enabled: boolean; recovery_codes: string[] };

export const securityApi = {
    login(email: string, password: string): Promise<ApiResponse<LoginResult>> {
        return api.post('/auth/login', { email, password });
    },
    verifyLogin(input: { code?: string; recovery_code?: string }): Promise<ApiResponse<User>> {
        return api.post('/auth/two-factor/verify', input);
    },
    acceptInvitation(input: { token: string; name: string; password: string; password_confirmation: string }): Promise<ApiResponse<User>> {
        return api.post('/auth/invitations/accept', input);
    },
    status(): Promise<ApiResponse<TwoFactorStatus>> {
        return api.get('/admin/two-factor');
    },
    setup(): Promise<ApiResponse<TwoFactorSetup>> {
        return api.post('/admin/two-factor/setup');
    },
    skipSetup(): Promise<ApiResponse<{ setup_skipped: boolean }>> {
        return api.post('/admin/two-factor/skip-setup');
    },
    confirm(code: string): Promise<ApiResponse<TwoFactorConfirmation>> {
        return api.post('/admin/two-factor/confirm', { code });
    },
    disable(input: { password: string; code: string }): Promise<ApiResponse<{ message: string }>> {
        return api.post('/admin/two-factor/disable', input);
    },
};
