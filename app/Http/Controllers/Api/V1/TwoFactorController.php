<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\UserResource;
use App\Models\User;
use App\Services\TwoFactorAuthenticationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class TwoFactorController extends Controller
{
    public function show(Request $request): JsonResponse
    {
        return response()->json(['data' => [
            'enabled' => $request->user()->two_factor_confirmed_at !== null,
            'confirmed_at' => $request->user()->two_factor_confirmed_at,
            'setup_skipped' => $request->hasSession()
                && (bool) $request->session()->get('auth.two_factor_setup_skipped', false),
        ]]);
    }

    public function skipSetup(Request $request): JsonResponse
    {
        $user = $request->user();
        abort_unless($this->isSuperAdmin($user), 403);

        if ($user->two_factor_confirmed_at !== null) {
            return response()->json(['message' => 'Two-factor authentication is already enabled.'], 409);
        }

        abort_if(! $request->hasSession(), 400, 'A browser session is required to skip setup.');

        $user->forceFill([
            'two_factor_secret' => null,
            'two_factor_recovery_codes' => null,
        ])->save();
        $request->session()->put('auth.two_factor_setup_skipped', true);

        return response()->json(['data' => ['setup_skipped' => true]]);
    }

    public function setup(Request $request, TwoFactorAuthenticationService $twoFactor): JsonResponse
    {
        $user = $request->user();
        abort_unless($this->isSuperAdmin($user), 403);

        if ($user->two_factor_confirmed_at !== null) {
            return response()->json(['message' => 'Two-factor authentication is already enabled.'], 409);
        }

        $secret = $twoFactor->newSecret();
        $user->forceFill([
            'two_factor_secret' => $secret,
            'two_factor_recovery_codes' => [],
        ])->save();

        return response()->json(['data' => [
            'secret' => $secret,
            'otpauth_uri' => $twoFactor->provisioningUri($user, $secret),
        ]]);
    }

    public function confirm(Request $request, TwoFactorAuthenticationService $twoFactor): JsonResponse
    {
        $validated = $request->validate(['code' => ['required', 'digits:6']]);
        $user = $request->user();
        abort_unless($this->isSuperAdmin($user), 403);

        if ($user->two_factor_confirmed_at !== null) {
            return response()->json(['message' => 'Two-factor authentication is already enabled.'], 409);
        }

        if ($user->two_factor_secret === null || ! $twoFactor->verifyCode($user->two_factor_secret, $validated['code'])) {
            throw ValidationException::withMessages(['code' => ['The authenticator code is invalid.']]);
        }

        $codes = $twoFactor->newRecoveryCodes();
        $user->forceFill([
            'two_factor_confirmed_at' => now(),
            'two_factor_recovery_codes' => $twoFactor->hashRecoveryCodes($codes),
        ])->save();
        if ($request->hasSession()) {
            $request->session()->forget('auth.two_factor_setup_skipped');
        }

        return response()->json(['data' => ['enabled' => true, 'recovery_codes' => $codes]]);
    }

    public function verifyLogin(Request $request, TwoFactorAuthenticationService $twoFactor): JsonResponse
    {
        $validated = $request->validate([
            'code' => ['required_without:recovery_code', 'nullable', 'digits:6'],
            'recovery_code' => ['required_without:code', 'nullable', 'string', 'max:32'],
        ]);
        $pendingUserId = $request->session()->get('auth.pending_two_factor_user_id');
        $pendingAt = $request->session()->get('auth.pending_two_factor_at');

        if (! is_string($pendingUserId) || ! is_numeric($pendingAt) || (int) $pendingAt < now()->subMinutes(5)->timestamp) {
            $request->session()->forget(['auth.pending_two_factor_user_id', 'auth.pending_two_factor_at']);
            throw ValidationException::withMessages(['code' => ['The two-factor login request expired. Sign in again.']]);
        }

        $user = User::query()->whereKey($pendingUserId)->where('status', 'active')->firstOrFail();
        abort_unless($this->isSuperAdmin($user) && $user->two_factor_confirmed_at !== null, 403);

        $verified = false;
        DB::transaction(function () use ($user, $validated, $twoFactor, &$verified): void {
            $lockedUser = User::query()->whereKey($user->id)->lockForUpdate()->firstOrFail();
            if (isset($validated['code'])) {
                $verified = $twoFactor->verifyCode((string) $lockedUser->two_factor_secret, $validated['code']);
            } else {
                $codes = $twoFactor->consumeRecoveryCode(
                    $lockedUser->two_factor_recovery_codes ?? [],
                    $validated['recovery_code'],
                );
                if ($codes !== false) {
                    $lockedUser->forceFill(['two_factor_recovery_codes' => $codes])->save();
                    $verified = true;
                }
            }
        });

        if (! $verified) {
            throw ValidationException::withMessages(['code' => ['The authenticator or recovery code is invalid.']]);
        }

        $request->session()->forget(['auth.pending_two_factor_user_id', 'auth.pending_two_factor_at']);
        Auth::guard('web')->login($user);
        $request->session()->regenerate();

        return response()->json(['data' => new UserResource($user)]);
    }

    public function disable(Request $request, TwoFactorAuthenticationService $twoFactor): JsonResponse
    {
        $validated = $request->validate([
            'password' => ['required', 'string'],
            'code' => ['required', 'digits:6'],
        ]);
        $user = $request->user();
        abort_unless($this->isSuperAdmin($user), 403);

        if (! Hash::check($validated['password'], $user->password)
            || ! $twoFactor->verifyCode((string) $user->two_factor_secret, $validated['code'])) {
            throw ValidationException::withMessages(['code' => ['The password or authenticator code is invalid.']]);
        }

        $user->forceFill([
            'two_factor_secret' => null,
            'two_factor_recovery_codes' => null,
            'two_factor_confirmed_at' => null,
        ])->save();

        return response()->json(['message' => 'Two-factor authentication has been disabled.']);
    }

    private function isSuperAdmin(?User $user): bool
    {
        return $user?->account_type === 'staff' && $user?->role === 'super_admin';
    }
}
