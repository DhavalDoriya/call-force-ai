<?php

use Illuminate\Support\Facades\Route;

Route::view('/', 'app');
Route::view('/checkout/success', 'app')->name('checkout.success');
Route::view('/checkout/cancel', 'app')->name('checkout.cancel');

Route::get('/{path}', function () {
    return view('app');
})->where('path', '^(?!api|sanctum).*$');
