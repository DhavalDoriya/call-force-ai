<?php

use Illuminate\Support\Facades\Route;

Route::view('/', 'app');
Route::view('/checkout/success', 'app')->name('checkout.success');
Route::view('/checkout/cancel', 'app')->name('checkout.cancel');

Route::prefix('workspace')->name('workspace.')->group(function (): void {
    Route::view('/overview', 'app')->name('overview');
    Route::view('/organizations', 'app')->name('organizations');
    Route::view('/agents', 'app')->name('agents');
    Route::view('/packages', 'app')->name('packages');
    Route::view('/payments', 'app')->name('payments');
    Route::view('/gateway', 'app')->name('gateway');
    Route::view('/finance', 'app')->name('finance');
    Route::view('/campaigns', 'app')->name('campaigns');
    Route::view('/campaigns/{campaign}', 'app')->name('campaigns.show');
    Route::view('/wallet', 'app')->name('wallet');
    Route::view('/audit-log', 'app')->name('audit-log');
    Route::view('/profile', 'app')->name('profile');
});

Route::get('/{path}', function () {
    return view('app');
})->where('path', '^(?!api|sanctum).*$');
