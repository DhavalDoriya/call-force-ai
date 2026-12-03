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
    organization?: { id: string; name: string };
    amount_minor: number;
    currency: string;
    credits: number;
    provider: string;
    status: string;
    paid_at: string | null;
    created_at: string;
};

export type CampaignStatus = 'draft' | 'queued' | 'running' | 'paused' | 'stopped' | 'completed' | 'failed';

export type Campaign = {
    id: string;
    organization_id: string;
    organization?: { id: string; name: string };
    agent?: { id: string; name: string };
    name: string;
    status: CampaignStatus;
    contact_count: number;
    completed_contacts_count?: number;
    remaining_contacts_count?: number;
    active_contacts_count?: number;
    failed_contacts_count?: number;
    outbound_number?: string | null;
    started_at?: string | null;
    created_at?: string | null;
    import_summary?: { accepted_count?: number; rejected_count?: number };
};

export type DashboardSummary = {
    organizations: { active: number; inactive: number; suspended: number };
    active_agents: number;
    calls_this_month: number;
    period: { key: '30d' | '90d' | '6m' | '12m'; from: string; to: string; previous_from: string; previous_to: string };
    calls_this_period: number;
    calls_previous_period: number;
    finance_this_period?: FinanceSummary;
    finance_previous_period?: FinanceSummary;
    finance_this_month?: FinanceSummary;
};

export type FinanceCall = {
    entry_id: string;
    call_id: string;
    organization: { id: string; name: string };
    agent: { id: string; name: string };
    status: 'queued' | 'dialing' | 'in_progress' | 'ended' | 'declined' | 'unanswered' | 'failed' | 'cancelled';
    currency: string;
    revenue_minor: number;
    cost_minor: number;
    profit_minor: number;
    duration_seconds: number;
    minutes: number;
    revenue_rate_minor: number;
    cost_per_minute_minor: number;
    occurred_at: string;
};

export type FinanceSummary = { revenue_minor: number; cost_minor: number; profit_minor: number };
export type FinanceOrganization = FinanceSummary & { organization_id: string; organization_name: string; duration_seconds: number; minutes: number; margin_percent: number | null };
export type FinanceSeriesPoint = FinanceSummary & { month: string; bucket: string; granularity: 'day' | 'week' | 'month' };
export type FinancialAdjustment = {
    id: string;
    organization?: { id: string; name: string };
    target_type: string;
    target_id: string;
    adjustment_type: string;
    reverses_adjustment_id: string | null;
    currency: string;
    credits_delta: number;
    revenue_delta_minor: number;
    cost_delta_minor: number;
    profit_delta_minor: number;
    reason: string;
    created_at: string;
};
export type Wallet = { balance_credits: number; credits_purchased: number; credits_used: number };
export type WalletTransaction = { id: string; type: string; credits_delta: number; balance_after: number; created_at: string };
export type PhoneNumber = { id: string; phone_e164: string; label: string | null; direction: string; status: string };
export type CampaignContact = { id: string; phone_e164: string; name: string | null; status: string; attempts: number; duration_seconds: number; last_failure_reason: string | null; last_attempt_at: string | null; completed_at: string | null };
export type CampaignActivityEvent = {
    id: string;
    type: 'campaign_started' | 'dialing_started' | 'outcome_recorded';
    occurred_at: string;
    contact_id: string | null;
    contact_name: string | null;
    phone_e164: string | null;
    attempt: number | null;
    outcome: string | null;
};
export type CampaignDetail = Campaign & { description: string | null; outbound_number: string | null; import_summary?: { accepted_count?: number; rejected_count?: number; rejected_rows?: Array<{ row: number; phone: string | null; reason: string }> } };
export type GatewaySettings = { provider: string; environment: 'test' | 'live'; publishable_key: string | null; key_last_four: string | null; is_active: boolean; has_secret_key: boolean; has_webhook_secret: boolean };
export type OrganizationSummary = { organization: Organization; agents: Agent[]; wallet: { balance_credits: number; transactions: WalletTransaction[] } | null };
export type CampaignProgress = {
    total: number;
    by_status: Record<string, number>;
    active_contacts: Array<Pick<CampaignContact, 'id' | 'phone_e164' | 'name' | 'status' | 'attempts' | 'last_attempt_at'>>;
    recent_activity: CampaignActivityEvent[];
};
export type CampaignImportResult = { accepted_count: number; rejected_count: number; rejected_rows: Array<{ row: number; phone: string | null; reason: string }> };
export type OrganizationMember = { id: string; name: string; email: string; role: string; status: string; membership_status: string };
export type OrganizationInvitation = { id: string; email: string; role: string; expires_at: string; created_at: string };
export type AuditLogEntry = { id: string; action: string; entity_type: string; entity_id: string | null; old_values: Record<string, unknown> | null; new_values: Record<string, unknown> | null; ip_address: string | null; created_at: string; user: { id: string; name: string; email: string } | null };

export type OrganizationInput = {
    code: string;
    slug: string;
    name: string;
    email: string;
    phone: string;
    status?: Organization['status'];
    sms_enabled?: boolean;
    call_transfer_enabled?: boolean;
    caller_memory_enabled?: boolean;
    currency?: string;
    max_concurrent_calls?: number;
};

export type AgentInput = {
    organization_id: string;
    code: string;
    name: string;
    phone_e164?: string | null;
    voice_provider?: string | null;
    voice_id?: string | null;
    voice_name?: string | null;
    languages?: string[];
    call_direction: Agent['call_direction'];
    call_type: Agent['call_type'];
    status?: Agent['status'];
    caller_memory_enabled?: boolean;
    call_transfer_enabled?: boolean;
    transfer_phone_e164?: string | null;
};

export type PackageInput = {
    code: string;
    name: string;
    description?: string | null;
    price_minor: number;
    currency: string;
    credits: number;
    validity_days?: number | null;
    status: Package['status'];
    sort_order?: number;
};

export type GatewayInput = {
    provider: string;
    environment: 'test' | 'live';
    secret_key?: string;
    webhook_secret?: string;
    publishable_key?: string;
    is_active: boolean;
};

export type FinancialAdjustmentInput = {
    target_type: 'call_ledger_entry' | 'wallet' | 'payment' | 'financial_adjustment';
    target_id: string;
    adjustment_type: 'adjustment' | 'reversal';
    credits_delta?: number;
    revenue_delta_minor?: number;
    cost_delta_minor?: number;
    reason: string;
    idempotency_key: string;
};
