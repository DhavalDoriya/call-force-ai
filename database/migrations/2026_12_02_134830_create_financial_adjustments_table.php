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
        Schema::create('financial_adjustments', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignUuid('organization_id')->constrained()->restrictOnDelete();
            $table->foreignUuid('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignUuid('reverses_adjustment_id')->nullable()->unique()
                ->constrained('financial_adjustments')->restrictOnDelete();
            $table->string('target_type', 32);
            $table->uuid('target_id');
            $table->string('adjustment_type', 16);
            $table->string('currency', 3)->default('INR');
            $table->bigInteger('credits_delta')->default(0);
            $table->bigInteger('revenue_delta_minor')->default(0);
            $table->bigInteger('cost_delta_minor')->default(0);
            $table->string('reason', 500);
            $table->string('idempotency_key')->unique();
            $table->string('request_hash', 64);
            $table->timestamps();
            $table->index(['target_type', 'target_id']);
            $table->index(['organization_id', 'created_at']);
        });

        Schema::table('wallet_transactions', function (Blueprint $table): void {
            $table->foreignUuid('financial_adjustment_id')->nullable()->unique()
                ->constrained('financial_adjustments')->nullOnDelete();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('wallet_transactions', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('financial_adjustment_id');
        });

        Schema::dropIfExists('financial_adjustments');
    }
};
