<?php

namespace Database\Factories;

use App\Models\Agent;
use App\Models\Organization;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Agent>
 */
class AgentFactory extends Factory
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
            'code' => strtoupper(fake()->unique()->bothify('AG-####')),
            'name' => fake()->name(),
            'phone_e164' => fake()->e164PhoneNumber(),
            'voice_provider' => 'demo',
            'voice_id' => fake()->word(),
            'voice_name' => fake()->firstName(),
            'languages' => ['en'],
            'call_direction' => fake()->randomElement(['inbound', 'outbound', 'both']),
            'call_type' => fake()->randomElement(['sip', 'web']),
            'status' => fake()->randomElement(['active', 'active', 'inactive']),
            'caller_memory_enabled' => fake()->boolean(),
            'call_transfer_enabled' => false,
        ];
    }
}
