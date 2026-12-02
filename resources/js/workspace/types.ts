import type { User } from '../types/api';

export type IconName = 'overview' | 'organizations' | 'agents' | 'packages' | 'payments' | 'gateway' | 'finance' | 'campaigns' | 'wallet' | 'audit' | 'logout' | 'close' | 'previous' | 'next' | 'alert' | 'check' | 'view' | 'edit' | 'delete' | 'export' | 'sort' | 'calendar' | 'plus' | 'filter';
export type SectionProps = { user: User; notify: (message: string, error?: boolean) => void; organizationId?: string };
