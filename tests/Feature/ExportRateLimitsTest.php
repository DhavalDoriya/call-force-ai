<?php

namespace Tests\Feature;

use Tests\TestCase;

class ExportRateLimitsTest extends TestCase
{
    public function test_contact_imports_and_large_exports_are_rate_limited(): void
    {
        $expectedLimits = [
            'api.v1.organization.campaigns.import' => 'throttle:5,1',
            'api.v1.organization.campaigns.report' => 'throttle:10,1',
            'api.v1.admin.campaigns.report' => 'throttle:10,1',
            'api.v1.admin.organizations.export' => 'throttle:10,1',
            'api.v1.admin.payments.export' => 'throttle:10,1',
            'api.v1.admin.finance.export' => 'throttle:10,1',
        ];

        foreach ($expectedLimits as $routeName => $expectedLimit) {
            $route = app('router')->getRoutes()->getByName($routeName);
            $this->assertNotNull($route, "Route [{$routeName}] should exist.");
            $this->assertContains($expectedLimit, $route->gatherMiddleware(), "Route [{$routeName}] should be throttled.");
        }
    }
}
