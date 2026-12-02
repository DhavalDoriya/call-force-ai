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

Route::get('/health', fn () => response()->json(['status' => 'ok']));

Route::prefix('v1')->name('api.v1.')->group(function (): void {
    Route::post('/webhooks/{provider}', [PaymentController::class, 'webhook'])
        ->middleware('throttle:60,1')->name('webhooks.payment');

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

    Route::middleware(['auth:sanctum', 'staff.role:super_admin,finance,support', 'staff.two-factor'])
        ->prefix('admin')->name('admin.')
        ->group(function (): void {
            Route::get('/payments/export', [PaymentController::class, 'adminExport'])->middleware('throttle:10,1')->name('payments.export');
            Route::get('/payments', [PaymentController::class, 'adminIndex'])->name('payments.index');
            Route::get('/organizations/export', [OrganizationController::class, 'export'])->middleware('throttle:10,1')->name('organizations.export');
            Route::post('/organizations/bulk-actions', [OrganizationController::class, 'bulkAction'])
                ->middleware('staff.role:super_admin,support')->name('organizations.bulk-actions');
            Route::get('/organizations/{organization}/summary', [OrganizationController::class, 'summary'])->name('organizations.summary');
            Route::post('/organizations/{organization}/activate', [OrganizationController::class, 'activate'])
                ->middleware('staff.role:super_admin,support')->name('organizations.activate');
            Route::post('/organizations/{organization}/deactivate', [OrganizationController::class, 'deactivate'])
                ->middleware('staff.role:super_admin,support')->name('organizations.deactivate');
            Route::apiResource('organizations', OrganizationController::class)
                ->except(['store', 'update', 'destroy'])
                ->names('organizations');
            Route::post('/organizations', [OrganizationController::class, 'store'])
                ->middleware('staff.role:super_admin,support')->name('organizations.store');
            Route::match(['put', 'patch'], '/organizations/{organization}', [OrganizationController::class, 'update'])
                ->middleware('staff.role:super_admin,support')->name('organizations.update');
            Route::delete('/organizations/{organization}', [OrganizationController::class, 'destroy'])
                ->middleware('staff.role:super_admin,support')->name('organizations.destroy');

            Route::get('/organizations/{organization}/users', [OrganizationUserController::class, 'index'])
                ->middleware('staff.role:super_admin,support')->name('organizations.users.index');
            Route::post('/organizations/{organization}/users', [OrganizationInvitationController::class, 'store'])
                ->middleware('staff.role:super_admin')->name('organizations.users.store');
            Route::delete('/organizations/{organization}/users/{user}', [OrganizationUserController::class, 'destroy'])
                ->middleware('staff.role:super_admin')->name('organizations.users.destroy');
            Route::post('/organizations/{organization}/invitations/{invitation}/reissue', [OrganizationInvitationController::class, 'reissue'])
                ->middleware('staff.role:super_admin')->name('organizations.invitations.reissue');
            Route::delete('/organizations/{organization}/invitations/{invitation}', [OrganizationInvitationController::class, 'destroy'])
                ->middleware('staff.role:super_admin')->name('organizations.invitations.destroy');

            Route::get('/agents', [AgentController::class, 'index'])->name('agents.index');
            Route::post('/agents', [AgentController::class, 'store'])->middleware('staff.role:super_admin,support')->name('agents.store');
            Route::get('/agents/{agent}', [AgentController::class, 'show'])->name('agents.show');
            Route::match(['put', 'patch'], '/agents/{agent}', [AgentController::class, 'update'])
                ->middleware('staff.role:super_admin,support')->name('agents.update');
            Route::delete('/agents/{agent}', [AgentController::class, 'destroy'])
                ->middleware('staff.role:super_admin,support')->name('agents.destroy');

            Route::get('/campaigns', [CampaignController::class, 'adminIndex'])
                ->middleware('staff.role:super_admin,support')->name('campaigns.index');
            Route::get('/campaigns/{campaign}', [CampaignController::class, 'show'])
                ->middleware('staff.role:super_admin,support')->name('campaigns.show');
            Route::get('/campaigns/{campaign}/progress', [CampaignController::class, 'progress'])
                ->middleware('staff.role:super_admin,support')->name('campaigns.progress');
            Route::get('/campaigns/{campaign}/contacts', [CampaignController::class, 'contacts'])
                ->middleware('staff.role:super_admin,support')->name('campaigns.contacts');
            Route::get('/campaigns/{campaign}/report', [CampaignController::class, 'report'])
                ->middleware(['staff.role:super_admin,support', 'throttle:10,1'])->name('campaigns.report');
            Route::post('/campaigns/{campaign}/start', [CampaignController::class, 'start'])
                ->middleware('staff.role:super_admin,support')->name('campaigns.start');
            Route::post('/campaigns/{campaign}/pause', [CampaignController::class, 'pause'])
                ->middleware('staff.role:super_admin,support')->name('campaigns.pause');
            Route::post('/campaigns/{campaign}/resume', [CampaignController::class, 'resume'])
                ->middleware('staff.role:super_admin,support')->name('campaigns.resume');
            Route::post('/campaigns/{campaign}/stop', [CampaignController::class, 'stop'])
                ->middleware('staff.role:super_admin,support')->name('campaigns.stop');

            Route::get('/dashboard/summary', [DashboardController::class, 'summary'])->name('dashboard.summary');
            Route::get('/dashboard/finance-series', [DashboardController::class, 'financeSeries'])
                ->middleware('staff.role:super_admin,finance')->name('dashboard.finance-series');
            Route::get('/finance/calls', [FinanceController::class, 'calls'])
                ->middleware('staff.role:super_admin,finance')->name('finance.calls');
            Route::get('/finance/organizations', [FinanceController::class, 'organizations'])
                ->middleware('staff.role:super_admin,finance')->name('finance.organizations');
            Route::get('/finance/export', [FinanceController::class, 'export'])
                ->middleware(['staff.role:super_admin,finance', 'throttle:10,1'])->name('finance.export');
            Route::get('/financial-adjustments', [FinancialAdjustmentController::class, 'index'])
                ->middleware('staff.role:super_admin,finance')->name('financial-adjustments.index');
            Route::post('/financial-adjustments', [FinancialAdjustmentController::class, 'store'])
                ->middleware('staff.role:super_admin')->name('financial-adjustments.store');

            Route::get('/packages/{package}', [PackageController::class, 'show'])
                ->middleware('staff.role:super_admin,finance')->name('packages.show');
            Route::get('/packages', [PackageController::class, 'index'])
                ->middleware('staff.role:super_admin,finance')->name('packages.index');
            Route::post('/packages', [PackageController::class, 'store'])
                ->middleware('staff.role:super_admin')->name('packages.store');
            Route::match(['put', 'patch'], '/packages/{package}', [PackageController::class, 'update'])
                ->middleware('staff.role:super_admin')->name('packages.update');
            Route::delete('/packages/{package}', [PackageController::class, 'destroy'])
                ->middleware('staff.role:super_admin')->name('packages.destroy');

            Route::get('/payment-gateway', [PaymentGatewaySettingController::class, 'show'])
                ->middleware('staff.role:super_admin')->name('payment-gateway.show');
            Route::patch('/payment-gateway', [PaymentGatewaySettingController::class, 'update'])
                ->middleware('staff.role:super_admin')->name('payment-gateway.update');
            Route::post('/payment-gateway/test', [PaymentGatewaySettingController::class, 'test'])
                ->middleware('staff.role:super_admin')->name('payment-gateway.test');
            Route::get('/audit-logs', [AuditLogController::class, 'index'])
                ->middleware('staff.role:super_admin')->name('audit-logs.index');
        });

    Route::middleware(['auth:sanctum', 'account.active'])->prefix('organization')->name('organization.')->group(function (): void {
        Route::get('/packages', [PackageController::class, 'available'])->name('packages');
        Route::get('/agents', [OrganizationAgentController::class, 'index'])->name('agents.index');
        Route::get('/phone-numbers', [OrganizationPhoneNumberController::class, 'index'])->name('phone-numbers.index');
        Route::get('/wallet', [WalletController::class, 'show'])->name('wallet.show');
        Route::get('/wallet/transactions', [WalletController::class, 'transactions'])->name('wallet.transactions');
        Route::get('/payments', [PaymentController::class, 'index'])->name('payments.index');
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
