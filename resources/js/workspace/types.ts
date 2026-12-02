import type { User } from '../types/api';

export type IconName = 'overview' | 'organizations' | 'agents' | 'packages' | 'payments' | 'gateway' | 'finance' | 'campaigns' | 'wallet' | 'audit' | 'logout' | 'close' | 'previous' | 'next' | 'chevronRight' | 'alert' | 'check' | 'view' | 'edit' | 'delete' | 'export' | 'sort' | 'calendar' | 'plus' | 'filter' | 'phone' | 'phoneCall' | 'loader' | 'queue' | 'pause' | 'play' | 'stop' | 'users' | 'clock' | 'declined' | 'unanswered';
export type SectionProps = { user: User; notify: (message: string, error?: boolean) => void; organizationId?: string };
