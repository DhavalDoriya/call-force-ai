import type { User } from '../types/api';
export type { IconName } from '../shared/icon-types';

export type SectionProps = { user: User; notify: (message: string, error?: boolean) => void; organizationId?: string };
