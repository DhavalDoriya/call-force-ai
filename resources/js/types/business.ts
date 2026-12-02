export type Organization = {
    id: string;
    code: string;
    slug: string;
    name: string;
    email: string;
    phone: string;
    status: 'active' | 'inactive' | 'suspended';
    features: {
        sms_enabled: boolean;
        call_transfer_enabled: boolean;
        caller_memory_enabled: boolean;
    };
    currency: string;
    max_concurrent_calls: number;
    agents_count?: number;
};

export type Agent = {
    id: string;
    organization_id: string;
    organization?: { id: string; name: string };
    code: string;
    name: string;
    phone_e164: string | null;
    voice: { provider: string | null; id: string | null; name: string | null };
    languages: string[];
    call_direction: 'inbound' | 'outbound' | 'both';
    call_type: 'sip' | 'web';
    status: 'draft' | 'active' | 'inactive';
    caller_memory_enabled: boolean;
    call_transfer_enabled: boolean;
    transfer_phone_e164: string | null;
};

export type Package = {
    id: string;
    code: string;
    name: string;
    description: string | null;
    price_minor: number;
    currency: string;
    credits: number;
    validity_days: number | null;
    status: 'active' | 'inactive';
    sort_order: number;
};

export type Payment = {
    id: string;
    package_id: string | null;
    package_name: string;
    amount_minor: number;
    currency: string;
    credits: number;
    provider: string;
    status: string;
    paid_at: string | null;
    created_at: string;
};
