<?php

use App\Http\Controllers\Api\V1\AgentController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\OrganizationController;
use Illuminate\Support\Facades\Route;

Route::get('/health', fn () => response()->json(['status' => 'ok']));

Route::prefix('v1')->name('api.v1.')->group(function (): void {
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
        });
});
