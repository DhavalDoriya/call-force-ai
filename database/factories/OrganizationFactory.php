<?php

namespace Database\Factories;

use App\Models\Organization;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Organization>
 */
class OrganizationFactory extends Factory
{
    /**
     * Define the model's default state.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'code' => strtoupper(fake()->unique()->bothify('ORG-####')),
            'slug' => fake()->unique()->slug(3),
            'name' => fake()->company(),
            'email' => fake()->companyEmail(),
            'phone' => fake()->e164PhoneNumber(),
            'status' => fake()->randomElement(['active', 'active', 'inactive']),
            'sms_enabled' => fake()->boolean(),
            'call_transfer_enabled' => fake()->boolean(),
            'caller_memory_enabled' => fake()->boolean(),
            'currency' => 'INR',
            'max_concurrent_calls' => 3,
        ];
    }
}
