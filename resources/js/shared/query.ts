export type Filters = Record<string, string | number | boolean | undefined>;

export function queryString(filters: Filters): string {
    const params = new URLSearchParams();

    Object.entries(filters).forEach(([key, value]) => {
        if (value !== undefined && value !== '') {
            params.set(key, String(value));
        }
    });

    const encoded = params.toString();

    return encoded ? `?${encoded}` : '';
}
