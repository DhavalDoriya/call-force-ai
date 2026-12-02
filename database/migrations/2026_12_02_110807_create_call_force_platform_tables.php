<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->string('account_type')->default('staff')->index();
            $table->string('status')->default('active')->index();
            $table->string('role')->default('support')->index();
        });

        Schema::create('organizations', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('code')->unique();
            $table->string('slug')->unique();
            $table->string('name');
            $table->string('email');
            $table->string('phone', 32);
            $table->string('status')->default('active');
            $table->boolean('sms_enabled')->default(false);
            $table->boolean('call_transfer_enabled')->default(false);
            $table->boolean('caller_memory_enabled')->default(false);
            $table->string('currency', 3)->default('INR');
            $table->unsignedSmallInteger('max_concurrent_calls')->default(3);
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['status', 'created_at']);
        });

        Schema::create('organization_users', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('user_id')->constrained()->cascadeOnDelete();
            $table->string('role')->default('member');
            $table->string('status')->default('active');
            $table->timestamps();
            $table->unique(['organization_id', 'user_id']);
            $table->index(['user_id', 'status']);
        });

        Schema::create('organization_invitations', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('invited_by')->constrained('users')->cascadeOnDelete();
            $table->string('email');
            $table->string('role')->default('admin');
            $table->string('token_hash')->unique();
            $table->timestamp('expires_at');
            $table->timestamp('accepted_at')->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();
            $table->index(['organization_id', 'email']);
        });

        Schema::create('organization_phone_numbers', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->string('phone_e164', 16);
            $table->string('label')->nullable();
            $table->string('direction')->default('outbound');
            $table->string('status')->default('active');
            $table->boolean('is_default')->default(false);
            $table->timestamp('verified_at')->nullable();
            $table->timestamps();
            $table->unique(['organization_id', 'phone_e164']);
        });

        Schema::create('agents', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->restrictOnDelete();
            $table->string('code')->unique();
            $table->string('name');
            $table->string('phone_e164', 16)->nullable();
            $table->string('voice_provider')->nullable();
            $table->string('voice_id')->nullable();
            $table->string('voice_name')->nullable();
            $table->json('languages')->nullable();
            $table->string('call_direction')->default('outbound');
            $table->string('call_type')->default('web');
            $table->string('status')->default('active');
            $table->boolean('caller_memory_enabled')->default(false);
            $table->boolean('call_transfer_enabled')->default(false);
            $table->string('transfer_phone_e164', 16)->nullable();
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['organization_id', 'status']);
            $table->index(['organization_id', 'call_direction']);
            $table->index(['organization_id', 'call_type']);
        });

        Schema::create('packages', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('code')->unique();
            $table->string('name');
            $table->text('description')->nullable();
            $table->unsignedBigInteger('price_minor');
            $table->string('currency', 3)->default('INR');
            $table->unsignedInteger('credits');
            $table->unsignedInteger('validity_days')->nullable();
            $table->string('status')->default('active');
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->timestamps();
            $table->softDeletes();
        });

        Schema::create('payment_gateway_settings', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('provider')->default('stripe');
            $table->string('environment')->default('test');
            $table->text('secret_key')->nullable();
            $table->text('webhook_secret')->nullable();
            $table->string('publishable_key')->nullable();
            $table->string('key_last_four', 4)->nullable();
            $table->boolean('is_active')->default(false);
            $table->foreignUuid('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });

        Schema::create('payments', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->restrictOnDelete();
            $table->foreignUuid('package_id')->nullable()->constrained()->nullOnDelete();
            $table->string('provider')->default('stripe');
            $table->string('provider_session_id')->nullable()->unique();
            $table->string('provider_payment_id')->nullable()->unique();
            $table->string('status')->default('pending');
            $table->string('package_name');
            $table->unsignedBigInteger('amount_minor');
            $table->string('currency', 3);
            $table->unsignedInteger('credits');
            $table->timestamp('paid_at')->nullable();
            $table->json('metadata')->nullable();
            $table->timestamps();
            $table->index(['organization_id', 'status', 'created_at']);
        });

        Schema::create('webhook_events', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->string('provider');
            $table->string('event_id');
            $table->string('event_type');
            $table->string('status')->default('received');
            $table->foreignUuid('payment_id')->nullable()->constrained()->nullOnDelete();
            $table->unsignedSmallInteger('attempts')->default(0);
            $table->timestamp('processed_at')->nullable();
            $table->text('failure_reason')->nullable();
            $table->timestamps();
            $table->unique(['provider', 'event_id']);
        });

        Schema::create('wallets', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->unique()->constrained()->restrictOnDelete();
            $table->unsignedBigInteger('balance_credits')->default(0);
            $table->unsignedBigInteger('credits_purchased')->default(0);
            $table->unsignedBigInteger('credits_used')->default(0);
            $table->timestamps();
        });

        Schema::create('campaigns', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->restrictOnDelete();
            $table->foreignUuid('agent_id')->constrained()->restrictOnDelete();
            $table->foreignUuid('outbound_number_id')->nullable()->constrained('organization_phone_numbers')->nullOnDelete();
            $table->foreignUuid('created_by')->constrained('users')->restrictOnDelete();
            $table->string('name');
            $table->text('description')->nullable();
            $table->string('status')->default('draft');
            $table->string('outbound_number_snapshot', 16)->nullable();
            $table->string('source_filename')->nullable();
            $table->json('import_summary')->nullable();
            $table->unsignedInteger('contact_count')->default(0);
            $table->unsignedSmallInteger('max_attempts')->default(3);
            $table->unsignedSmallInteger('retry_delay_seconds')->default(60);
            $table->timestamp('started_at')->nullable();
            $table->timestamp('paused_at')->nullable();
            $table->timestamp('stopped_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
            $table->softDeletes();
            $table->index(['organization_id', 'status', 'created_at']);
            $table->index(['agent_id', 'status']);
        });

        Schema::create('campaign_contacts', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('campaign_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('organization_id')->constrained()->restrictOnDelete();
            $table->string('phone_e164', 16);
            $table->string('name')->nullable();
            $table->text('context')->nullable();
            $table->json('custom_data')->nullable();
            $table->string('status')->default('pending');
            $table->unsignedSmallInteger('attempts')->default(0);
            $table->unsignedInteger('total_duration_seconds')->default(0);
            $table->text('last_failure_reason')->nullable();
            $table->timestamp('last_attempt_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();
            $table->unique(['campaign_id', 'phone_e164']);
            $table->index(['campaign_id', 'status']);
            $table->index(['organization_id', 'phone_e164']);
        });

        Schema::create('calls', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->restrictOnDelete();
            $table->foreignUuid('agent_id')->constrained()->restrictOnDelete();
            $table->foreignUuid('campaign_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignUuid('campaign_contact_id')->nullable()->constrained()->nullOnDelete();
            $table->unsignedSmallInteger('attempt_number')->default(1);
            $table->string('direction')->default('outbound');
            $table->string('status');
            $table->string('from_phone_e164', 16)->nullable();
            $table->string('to_phone_e164', 16)->nullable();
            $table->unsignedInteger('duration_seconds')->default(0);
            $table->unsignedInteger('credits_charged')->default(0);
            $table->unsignedInteger('revenue_rate_minor')->default(0);
            $table->unsignedInteger('cost_per_minute_minor')->default(0);
            $table->timestamp('started_at')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->text('failure_reason')->nullable();
            $table->timestamps();
            $table->unique(['campaign_contact_id', 'attempt_number']);
            $table->index(['organization_id', 'created_at']);
            $table->index(['agent_id', 'created_at']);
            $table->index(['campaign_id', 'status']);
            $table->index(['status', 'created_at']);
        });

        Schema::create('wallet_transactions', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('wallet_id')->constrained()->restrictOnDelete();
            $table->foreignUuid('organization_id')->constrained()->restrictOnDelete();
            $table->foreignUuid('payment_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->foreignUuid('call_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->string('type');
            $table->bigInteger('credits_delta');
            $table->unsignedBigInteger('balance_before');
            $table->unsignedBigInteger('balance_after');
            $table->string('idempotency_key')->unique();
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
            $table->index(['organization_id', 'created_at']);
        });

        Schema::create('call_ledger_entries', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('call_id')->unique()->constrained()->restrictOnDelete();
            $table->foreignUuid('organization_id')->constrained()->restrictOnDelete();
            $table->foreignUuid('agent_id')->constrained()->restrictOnDelete();
            $table->string('currency', 3)->default('INR');
            $table->bigInteger('revenue_minor')->default(0);
            $table->bigInteger('cost_minor')->default(0);
            $table->bigInteger('profit_minor')->default(0);
            $table->unsignedInteger('credits_charged')->default(0);
            $table->unsignedInteger('revenue_rate_minor')->default(0);
            $table->unsignedInteger('cost_per_minute_minor')->default(0);
            $table->timestamps();
            $table->index(['organization_id', 'created_at']);
            $table->index(['agent_id', 'created_at']);
        });

        Schema::create('agent_campaign_locks', function (Blueprint $table): void {
            $table->foreignUuid('agent_id')->primary()->constrained()->cascadeOnDelete();
            $table->foreignUuid('campaign_id')->unique()->constrained()->cascadeOnDelete();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->timestamp('locked_at');
        });

        Schema::create('active_campaign_numbers', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('campaign_id')->constrained()->cascadeOnDelete();
            $table->foreignUuid('contact_id')->constrained('campaign_contacts')->cascadeOnDelete();
            $table->string('phone_e164', 16);
            $table->timestamps();
            $table->unique(['organization_id', 'phone_e164']);
            $table->unique('contact_id');
        });

        Schema::create('organization_call_slots', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('slot_number');
            $table->foreignUuid('call_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->timestamp('acquired_at')->nullable();
            $table->timestamp('lease_expires_at')->nullable();
            $table->timestamps();
            $table->unique(['organization_id', 'slot_number']);
        });

        Schema::create('audit_logs', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('action');
            $table->string('entity_type');
            $table->uuid('entity_id')->nullable();
            $table->json('old_values')->nullable();
            $table->json('new_values')->nullable();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'created_at']);
            $table->index(['entity_type', 'entity_id']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('audit_logs');
        Schema::dropIfExists('organization_call_slots');
        Schema::dropIfExists('active_campaign_numbers');
        Schema::dropIfExists('agent_campaign_locks');
        Schema::dropIfExists('call_ledger_entries');
        Schema::dropIfExists('wallet_transactions');
        Schema::dropIfExists('calls');
        Schema::dropIfExists('campaign_contacts');
        Schema::dropIfExists('campaigns');
        Schema::dropIfExists('wallets');
        Schema::dropIfExists('webhook_events');
        Schema::dropIfExists('payments');
        Schema::dropIfExists('payment_gateway_settings');
        Schema::dropIfExists('packages');
        Schema::dropIfExists('agents');
        Schema::dropIfExists('organization_phone_numbers');
        Schema::dropIfExists('organization_invitations');
        Schema::dropIfExists('organization_users');
        Schema::dropIfExists('organizations');
        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn(['account_type', 'status', 'role']);
        });
    }
};
