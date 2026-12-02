<?php

namespace Database\Factories;

use App\Models\FinancialAdjustment;
use App\Models\Organization;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<FinancialAdjustment>
 */
class FinancialAdjustmentFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'organization_id' => Organization::factory(),
            'created_by' => User::factory(),
            'target_type' => 'wallet',
            'target_id' => (string) Str::uuid(),
            'adjustment_type' => 'adjustment',
            'currency' => 'INR',
            'credits_delta' => 1,
            'revenue_delta_minor' => 0,
            'cost_delta_minor' => 0,
            'reason' => fake()->sentence(),
            'idempotency_key' => (string) Str::uuid(),
            'request_hash' => str_repeat('a', 64),
        ];
    }
}
