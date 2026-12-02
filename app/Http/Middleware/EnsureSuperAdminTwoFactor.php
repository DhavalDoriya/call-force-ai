<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureSuperAdminTwoFactor
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        $setupSkipped = $request->hasSession()
            && (bool) $request->session()->get('auth.two_factor_setup_skipped', false);

        if ($user?->account_type === 'staff'
            && $user?->role === 'super_admin'
            && $user->two_factor_confirmed_at === null
            && ! $setupSkipped) {
            return response()->json([
                'message' => 'Set up two-factor authentication to access the admin panel.',
                'code' => 'two_factor_setup_required',
            ], 403);
        }

        return $next($request);
    }
}
