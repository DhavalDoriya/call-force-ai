<?php

use App\Http\Controllers\Api\V1\AgentController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\FinanceController;
use App\Http\Controllers\Api\V1\OrganizationController;
use App\Http\Controllers\Api\V1\PackageController;
use App\Http\Controllers\Api\V1\PaymentController;
use App\Http\Controllers\Api\V1\PaymentGatewaySettingController;
use Illuminate\Support\Facades\Route;

Route::get('/health', fn () => response()->json(['status' => 'ok']));

Route::prefix('v1')->name('api.v1.')->group(function (): void {
    Route::post('/webhooks/{provider}', [PaymentController::class, 'webhook'])
        ->middleware('throttle:60,1')->name('webhooks.payment');

    Route::prefix('auth')->name('auth.')->group(function (): void {
        Route::post('/login', [AuthController::class, 'login'])
            ->middleware('throttle:5,1')
            ->name('login');

        Route::middleware('auth:sanctum')->group(function (): void {
            Route::post('/logout', [AuthController::class, 'logout'])->name('logout');
            Route::get('/me', [AuthController::class, 'me'])->name('me');
        });
    });

    Route::middleware(['auth:sanctum', 'staff.role:super_admin,finance,support'])
        ->prefix('admin')->name('admin.')
        ->group(function (): void {
            Route::get('/organizations/export', [OrganizationController::class, 'export'])->name('organizations.export');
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

            Route::get('/agents', [AgentController::class, 'index'])->name('agents.index');
            Route::post('/agents', [AgentController::class, 'store'])->middleware('staff.role:super_admin,support')->name('agents.store');
            Route::get('/agents/{agent}', [AgentController::class, 'show'])->name('agents.show');
            Route::match(['put', 'patch'], '/agents/{agent}', [AgentController::class, 'update'])
                ->middleware('staff.role:super_admin,support')->name('agents.update');
            Route::delete('/agents/{agent}', [AgentController::class, 'destroy'])
                ->middleware('staff.role:super_admin,support')->name('agents.destroy');

            Route::get('/dashboard/summary', [DashboardController::class, 'summary'])->name('dashboard.summary');
            Route::get('/dashboard/finance-series', [DashboardController::class, 'financeSeries'])
                ->middleware('staff.role:super_admin,finance')->name('dashboard.finance-series');
            Route::get('/finance/calls', [FinanceController::class, 'calls'])
                ->middleware('staff.role:super_admin,finance')->name('finance.calls');
            Route::get('/finance/organizations', [FinanceController::class, 'organizations'])
                ->middleware('staff.role:super_admin,finance')->name('finance.organizations');
            Route::get('/finance/export', [FinanceController::class, 'export'])
                ->middleware('staff.role:super_admin,finance')->name('finance.export');

            Route::get('/packages', [PackageController::class, 'index'])->name('packages.index');
            Route::get('/packages/{package}', [PackageController::class, 'show'])->name('packages.show');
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
        });

    Route::middleware('auth:sanctum')->prefix('organization')->name('organization.')->group(function (): void {
        Route::get('/packages', [PackageController::class, 'available'])->name('packages');
        Route::get('/payments', [PaymentController::class, 'index'])->name('payments.index');
        Route::post('/checkout-sessions', [PaymentController::class, 'checkout'])
            ->middleware('throttle:10,1')->name('checkout-sessions.store');
        Route::get('/payments/{payment}', [PaymentController::class, 'show'])->name('payments.show');
    });
});
