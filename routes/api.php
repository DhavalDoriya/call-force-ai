<?php

use App\Http\Controllers\Api\V1\AgentController;
use App\Http\Controllers\Api\V1\AuditLogController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\CampaignController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\FinanceController;
use App\Http\Controllers\Api\V1\FinancialAdjustmentController;
use App\Http\Controllers\Api\V1\InvitationAcceptanceController;
use App\Http\Controllers\Api\V1\OrganizationAgentController;
use App\Http\Controllers\Api\V1\OrganizationController;
use App\Http\Controllers\Api\V1\OrganizationInvitationController;
use App\Http\Controllers\Api\V1\OrganizationPhoneNumberController;
use App\Http\Controllers\Api\V1\OrganizationUserController;
use App\Http\Controllers\Api\V1\PackageController;
use App\Http\Controllers\Api\V1\PaymentController;
use App\Http\Controllers\Api\V1\PaymentGatewaySettingController;
use App\Http\Controllers\Api\V1\TwoFactorController;
use App\Http\Controllers\Api\V1\WalletController;
use Illuminate\Support\Facades\Route;

// Lightweight probe for load balancers and local development.
Route::get('/health', fn () => response()->json(['status' => 'ok']));

Route::prefix('v1')->name('api.v1.')->group(function (): void {
    // Provider callbacks authenticate through their webhook signature, not a user session.
    Route::post('/webhooks/{provider}', [PaymentController::class, 'webhook'])
        ->middleware('throttle:60,1')->name('webhooks.payment');

    // Public sign-in and invitation acceptance; authenticated session actions are nested below.
    Route::prefix('auth')->name('auth.')->group(function (): void {
        Route::post('/login', [AuthController::class, 'login'])
            ->middleware('throttle:5,1')
            ->name('login');
        Route::post('/two-factor/verify', [TwoFactorController::class, 'verifyLogin'])
            ->middleware('throttle:5,1')->name('two-factor.verify');
        Route::post('/invitations/accept', [InvitationAcceptanceController::class, 'store'])
            ->middleware('throttle:10,1')->name('invitations.accept');

        Route::middleware('auth:sanctum')->group(function (): void {
            Route::post('/logout', [AuthController::class, 'logout'])->name('logout');
            Route::get('/me', [AuthController::class, 'me'])->middleware('account.active')->name('me');
        });
    });

    // Staff console routes require an active staff account and an allowed role. Super Admin TOTP is optional and verified during login when enabled.
    Route::middleware(['auth:sanctum', 'staff.role:super_admin,finance,support'])
        ->prefix('admin')->name('admin.')
        ->group(function (): void {
            // Shared read access is further narrowed below for role-specific data.
            Route::get('/payments/export', [PaymentController::class, 'adminExport'])->middleware('throttle:10,1')->name('payments.export');
            Route::get('/payments', [PaymentController::class, 'adminIndex'])->name('payments.index');
            Route::get('/organizations/export', [OrganizationController::class, 'export'])->middleware('throttle:10,1')->name('organizations.export');
            Route::get('/organizations/{organization}/summary', [OrganizationController::class, 'summary'])->name('organizations.summary');
            Route::apiResource('organizations', OrganizationController::class)
                ->except(['store', 'update', 'destroy'])
                ->names('organizations');
            Route::get('/agents', [AgentController::class, 'index'])->name('agents.index');
            Route::get('/agents/{agent}', [AgentController::class, 'show'])->name('agents.show');
            Route::get('/dashboard/summary', [DashboardController::class, 'summary'])->name('dashboard.summary');

            // Organization, agent, and campaign actions are for Super Admin and Support.
            Route::middleware('staff.role:super_admin,support')->group(function (): void {
                Route::post('/organizations/bulk-actions', [OrganizationController::class, 'bulkAction'])->name('organizations.bulk-actions');
                Route::post('/organizations/{organization}/activate', [OrganizationController::class, 'activate'])->name('organizations.activate');
                Route::post('/organizations/{organization}/deactivate', [OrganizationController::class, 'deactivate'])->name('organizations.deactivate');
                Route::post('/organizations', [OrganizationController::class, 'store'])->name('organizations.store');
                Route::match(['put', 'patch'], '/organizations/{organization}', [OrganizationController::class, 'update'])->name('organizations.update');
                Route::delete('/organizations/{organization}', [OrganizationController::class, 'destroy'])->name('organizations.destroy');

                Route::get('/organizations/{organization}/users', [OrganizationUserController::class, 'index'])->name('organizations.users.index');

                Route::post('/agents', [AgentController::class, 'store'])->name('agents.store');
                Route::match(['put', 'patch'], '/agents/{agent}', [AgentController::class, 'update'])->name('agents.update');
                Route::delete('/agents/{agent}', [AgentController::class, 'destroy'])->name('agents.destroy');

                // Finance is intentionally excluded from staff campaign access.
                Route::get('/campaigns', [CampaignController::class, 'adminIndex'])->name('campaigns.index');
                Route::get('/campaigns/{campaign}', [CampaignController::class, 'show'])->name('campaigns.show');
                Route::get('/campaigns/{campaign}/progress', [CampaignController::class, 'progress'])->name('campaigns.progress');
                Route::get('/campaigns/{campaign}/contacts', [CampaignController::class, 'contacts'])->name('campaigns.contacts');
                Route::get('/campaigns/{campaign}/report', [CampaignController::class, 'report'])
                    ->middleware('throttle:10,1')->name('campaigns.report');
                Route::post('/campaigns/{campaign}/start', [CampaignController::class, 'start'])->name('campaigns.start');
                Route::post('/campaigns/{campaign}/pause', [CampaignController::class, 'pause'])->name('campaigns.pause');
                Route::post('/campaigns/{campaign}/resume', [CampaignController::class, 'resume'])->name('campaigns.resume');
                Route::post('/campaigns/{campaign}/stop', [CampaignController::class, 'stop'])->name('campaigns.stop');
            });

            // Finance reports and package reads are available to Super Admin and Finance.
            Route::middleware('staff.role:super_admin,finance')->group(function (): void {
                Route::get('/dashboard/finance-series', [DashboardController::class, 'financeSeries'])->name('dashboard.finance-series');
                Route::get('/finance/calls', [FinanceController::class, 'calls'])->name('finance.calls');
                Route::get('/finance/organizations', [FinanceController::class, 'organizations'])->name('finance.organizations');
                Route::get('/finance/export', [FinanceController::class, 'export'])
                    ->middleware('throttle:10,1')->name('finance.export');
                Route::get('/financial-adjustments', [FinancialAdjustmentController::class, 'index'])->name('financial-adjustments.index');
                Route::get('/packages/{package}', [PackageController::class, 'show'])->name('packages.show');
                Route::get('/packages', [PackageController::class, 'index'])->name('packages.index');
            });

            // Sensitive configuration, audit, corrections, and package writes are Super Admin only.
            Route::middleware('staff.role:super_admin')->group(function (): void {
                Route::post('/organizations/{organization}/users', [OrganizationInvitationController::class, 'store'])->name('organizations.users.store');
                Route::delete('/organizations/{organization}/users/{user}', [OrganizationUserController::class, 'destroy'])->name('organizations.users.destroy');
                Route::post('/organizations/{organization}/invitations/{invitation}/reissue', [OrganizationInvitationController::class, 'reissue'])->name('organizations.invitations.reissue');
                Route::delete('/organizations/{organization}/invitations/{invitation}', [OrganizationInvitationController::class, 'destroy'])->name('organizations.invitations.destroy');
                Route::post('/financial-adjustments', [FinancialAdjustmentController::class, 'store'])->name('financial-adjustments.store');

                Route::post('/packages', [PackageController::class, 'store'])->name('packages.store');
                Route::match(['put', 'patch'], '/packages/{package}', [PackageController::class, 'update'])->name('packages.update');
                Route::delete('/packages/{package}', [PackageController::class, 'destroy'])->name('packages.destroy');
                Route::get('/payment-gateway', [PaymentGatewaySettingController::class, 'show'])->name('payment-gateway.show');
                Route::patch('/payment-gateway', [PaymentGatewaySettingController::class, 'update'])->name('payment-gateway.update');
                Route::post('/payment-gateway/test', [PaymentGatewaySettingController::class, 'test'])->name('payment-gateway.test');
                Route::get('/audit-logs', [AuditLogController::class, 'index'])->name('audit-logs.index');
            });
        });

    // Organization routes require an active account. Campaign ownership and role checks are enforced
    // in CampaignController so members can view, while organization owners/admins can manage.
    Route::middleware(['auth:sanctum', 'account.active'])->prefix('organization')->name('organization.')->group(function (): void {
        Route::get('/packages', [PackageController::class, 'available'])->name('packages');
        Route::get('/agents', [OrganizationAgentController::class, 'index'])->name('agents.index');
        Route::get('/phone-numbers', [OrganizationPhoneNumberController::class, 'index'])->name('phone-numbers.index');
        Route::get('/wallet', [WalletController::class, 'show'])->name('wallet.show');
        Route::get('/wallet/transactions', [WalletController::class, 'transactions'])->name('wallet.transactions');
        Route::get('/payments', [PaymentController::class, 'index'])->name('payments.index');
        Route::post('/payments/{payment}/refresh', [PaymentController::class, 'refreshPending'])->middleware('throttle:10,1')->name('payments.refresh');
        Route::post('/checkout-sessions', [PaymentController::class, 'checkout'])
            ->middleware('throttle:10,1')->name('checkout-sessions.store');
        Route::get('/payments/{payment}', [PaymentController::class, 'show'])->name('payments.show');

        Route::get('/campaigns', [CampaignController::class, 'index'])->name('campaigns.index');
        Route::post('/campaigns', [CampaignController::class, 'store'])->name('campaigns.store');
        Route::get('/campaigns/{campaign}', [CampaignController::class, 'show'])->name('campaigns.show');
        Route::post('/campaigns/{campaign}/contacts/import', [CampaignController::class, 'import'])
            ->middleware('throttle:5,1')->name('campaigns.import');
        Route::post('/campaigns/{campaign}/start', [CampaignController::class, 'start'])->name('campaigns.start');
        Route::post('/campaigns/{campaign}/pause', [CampaignController::class, 'pause'])->name('campaigns.pause');
        Route::post('/campaigns/{campaign}/resume', [CampaignController::class, 'resume'])->name('campaigns.resume');
        Route::post('/campaigns/{campaign}/stop', [CampaignController::class, 'stop'])->name('campaigns.stop');
        Route::get('/campaigns/{campaign}/progress', [CampaignController::class, 'progress'])->name('campaigns.progress');
        Route::get('/campaigns/{campaign}/contacts', [CampaignController::class, 'contacts'])->name('campaigns.contacts');
        Route::get('/campaigns/{campaign}/report', [CampaignController::class, 'report'])
            ->middleware('throttle:10,1')->name('campaigns.report');
    });

    // TOTP management is available to Super Admins from their profile, whether or not it is enabled.
    Route::middleware(['auth:sanctum', 'staff.role:super_admin'])
        ->prefix('admin/two-factor')->name('admin.two-factor.')
        ->group(function (): void {
            Route::get('/', [TwoFactorController::class, 'show'])->name('show');
            Route::post('/setup', [TwoFactorController::class, 'setup'])->name('setup');
            Route::post('/skip-setup', [TwoFactorController::class, 'skipSetup'])->name('skip-setup');
            Route::post('/confirm', [TwoFactorController::class, 'confirm'])->name('confirm');
            Route::post('/disable', [TwoFactorController::class, 'disable'])->name('disable');
        });

});
