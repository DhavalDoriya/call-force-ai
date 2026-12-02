<?php

return [
    'max_contacts' => (int) env('CAMPAIGN_MAX_CONTACTS', 5000),
    'max_import_bytes' => (int) env('CAMPAIGN_MAX_IMPORT_BYTES', 10485760),
    'max_attempts' => (int) env('CAMPAIGN_MAX_ATTEMPTS', 3),
    'retry_delay_seconds' => (int) env('CAMPAIGN_RETRY_DELAY_SECONDS', 60),
    'default_concurrency' => (int) env('CAMPAIGN_DEFAULT_CONCURRENCY', 3),
    'fake_dial_delay_ms' => (int) env('CAMPAIGN_FAKE_DIAL_DELAY_MS', 3000),
    'fake_duration_seconds' => (int) env('CAMPAIGN_FAKE_DURATION_SECONDS', 600),
    'credits_per_answered_call' => (int) env('CAMPAIGN_CREDITS_PER_ANSWERED_CALL', 1),
    'revenue_per_answered_call_minor' => (int) env('CAMPAIGN_REVENUE_PER_ANSWERED_CALL_MINOR', 1000),
    'cost_per_started_minute_minor' => (int) env('CAMPAIGN_COST_PER_STARTED_MINUTE_MINOR', 250),
];
