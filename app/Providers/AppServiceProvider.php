<?php

namespace App\Providers;

use App\Models\Agent;
use App\Models\Campaign;
use App\Models\FinancialAdjustment;
use App\Models\Organization;
use App\Models\OrganizationInvitation;
use App\Models\OrganizationUser;
use App\Models\Package;
use App\Models\PaymentGatewaySetting;
use App\Observers\AuditEventObserver;
use App\Services\FakeDialer;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(FakeDialer::class, fn (): FakeDialer => new FakeDialer(
            delayMilliseconds: (int) config('campaigns.fake_dial_delay_ms', 3000),
        ));
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Organization::observe(AuditEventObserver::class);
        Agent::observe(AuditEventObserver::class);
        Package::observe(AuditEventObserver::class);
        PaymentGatewaySetting::observe(AuditEventObserver::class);
        Campaign::observe(AuditEventObserver::class);
        FinancialAdjustment::observe(AuditEventObserver::class);
        OrganizationInvitation::observe(AuditEventObserver::class);
        OrganizationUser::observe(AuditEventObserver::class);
    }
}
