export function message(reason: unknown): string { return reason instanceof Error ? reason.message : 'The request could not be completed.'; }

export function money(minor: number, currency = 'INR'): string { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(minor / 100); }

export function auditValue(value: unknown): string {
    if (value === null || value === undefined || value === '') return '—';
    if (typeof value === 'object') return JSON.stringify(value, null, 2);
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    return String(value);
}

