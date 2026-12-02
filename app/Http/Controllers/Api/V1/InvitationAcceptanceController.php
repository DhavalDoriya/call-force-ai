<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\AcceptOrganizationInvitationRequest;
use App\Http\Resources\Api\V1\UserResource;
use App\Models\OrganizationInvitation;
use App\Models\OrganizationUser;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InvitationAcceptanceController extends Controller
{
    public function store(AcceptOrganizationInvitationRequest $request): JsonResponse
    {
        $tokenHash = hash('sha256', $request->validated('token'));

        $user = DB::transaction(function () use ($request, $tokenHash): User {
            $invitation = OrganizationInvitation::query()->where('token_hash', $tokenHash)->lockForUpdate()->first();

            if ($invitation === null || $invitation->accepted_at !== null || $invitation->revoked_at !== null
                || $invitation->expires_at->isPast()) {
                throw ValidationException::withMessages(['token' => ['This invitation is invalid, expired, revoked, or already used.']]);
            }

            if ($invitation->organization()->where('status', 'active')->doesntExist()) {
                throw ValidationException::withMessages(['token' => ['This organization is not active.']]);
            }

            $user = User::query()->whereRaw('LOWER(email) = ?', [$invitation->email])->lockForUpdate()->first();
            if ($user?->account_type === 'staff') {
                throw ValidationException::withMessages(['email' => ['This email is already assigned to a staff account.']]);
            }

            if ($user === null) {
                $user = User::query()->create([
                    'name' => $request->validated('name'),
                    'email' => $invitation->email,
                    'password' => $request->validated('password'),
                    'account_type' => 'organization',
                    'status' => 'active',
                    'role' => $invitation->role === 'admin' ? 'organization_admin' : 'organization_member',
                ]);
            } else {
                $user->update([
                    'name' => $request->validated('name'),
                    'password' => $request->validated('password'),
                    'status' => 'active',
                ]);
            }

            OrganizationUser::query()->updateOrCreate(
                ['organization_id' => $invitation->organization_id, 'user_id' => $user->id],
                ['role' => $invitation->role, 'status' => 'active'],
            );
            $invitation->update(['accepted_at' => now()]);

            return $user;
        });

        return response()->json(['data' => new UserResource($user)], 201);
    }
}
