<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Schedule::command('finance:email-monthly')
    ->monthlyOn(1, '08:00')
    ->timezone((string) config('app.timezone'))
    ->withoutOverlapping();

Schedule::command('campaigns:recover-expired-call-slots')
    ->everyMinute()
    ->withoutOverlapping();
