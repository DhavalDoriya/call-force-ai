<?php

namespace Tests\Feature;

use Database\Seeders\DemoDataSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class DemoDataSeederTest extends TestCase
{
    use RefreshDatabase;

    public function test_demo_seeder_creates_required_demo_scale_and_can_be_repeated(): void
    {
        $this->seed(DemoDataSeeder::class);

        $this->assertSame(50, DB::table('organizations')->count());
        $this->assertSame(200, DB::table('agents')->count());
        $this->assertSame(100, DB::table('organization_phone_numbers')->count());
        $this->assertSame(20_000, DB::table('calls')->count());
        $this->assertSame(20_000, DB::table('call_ledger_entries')->count());
        $this->assertSame(10, DB::table('campaigns')->count());
        $this->assertSame(1_000, DB::table('campaign_contacts')->count());
        $this->assertSame(100, DB::table('audit_logs')->where('action', 'like', 'demo.%')->count());
        $this->assertGreaterThanOrEqual(1_000, DB::table('wallet_transactions')->count());
        $this->assertGreaterThan(0, DB::table('call_ledger_entries')->where('profit_minor', '>', 0)->count());
        $this->assertGreaterThan(0, DB::table('call_ledger_entries')->where('profit_minor', '<', 0)->count());

        $this->seed(DemoDataSeeder::class);

        $this->assertSame(50, DB::table('organizations')->count());
        $this->assertSame(200, DB::table('agents')->count());
        $this->assertSame(100, DB::table('organization_phone_numbers')->count());
        $this->assertSame(20_000, DB::table('calls')->count());
        $this->assertSame(20_000, DB::table('call_ledger_entries')->count());
        $this->assertSame(10, DB::table('campaigns')->count());
        $this->assertSame(1_000, DB::table('campaign_contacts')->count());
        $this->assertSame(100, DB::table('audit_logs')->where('action', 'like', 'demo.%')->count());
    }
}
