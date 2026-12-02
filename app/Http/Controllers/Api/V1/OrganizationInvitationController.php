<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\InviteOrganizationUserRequest;
use App\Http\Resources\Api\V1\OrganizationInvitationResource;
use App\Models\Organization;
use App\Models\OrganizationInvitation;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class OrganizationInvitationController extends Controller
{
    public function store(InviteOrganizationUserRequest $request, Organization $organization): JsonResponse
    {
        $email = strtolower(trim($request->validated('email')));
        $role = $request->validated('role', 'admin');

        if ($organization->status !== 'active') {
            throw ValidationException::withMessages(['organization' => ['Only active organizations can receive invitations.']]);
        }

        $user = User::query()->whereRaw('LOWER(email) = ?', [$email])->first();
        if ($user?->account_type === 'staff') {
            throw ValidationException::withMessages(['email' => ['This email belongs to a staff account.']]);
        }

        $token = Str::random(64);
        $invitation = DB::transaction(function () use ($organization, $email, $role, $request, $token): OrganizationInvitation {
            $lockedOrganization = Organization::query()->whereKey($organization->id)->lockForUpdate()->firstOrFail();
            if ($lockedOrganization->status !== 'active') {
                throw ValidationException::withMessages(['organization' => ['Only active organizations can receive invitations.']]);
            }
            $hasActiveMembership = DB::table('organization_users')->join('users', 'users.id', '=', 'organization_users.user_id')
                ->where('organization_users.organization_id', $organization->id)
                ->whereRaw('LOWER(users.email) = ?', [$email])
                ->where('organization_users.status', 'active')->exists();

            if ($hasActiveMembership) {
                throw ValidationException::withMessages(['email' => ['This user already has active access to the organization.']]);
            }

            OrganizationInvitation::query()->where('organization_id', $organization->id)
                ->whereRaw('LOWER(email) = ?', [$email])->whereNull('accepted_at')->whereNull('revoked_at')
                ->get()->each(fn (OrganizationInvitation $existingInvitation) => $existingInvitation->update(['revoked_at' => now()]));

            return OrganizationInvitation::query()->create([
                'organization_id' => $organization->id,
                'invited_by' => $request->user()->id,
                'email' => $email,
                'role' => $role,
                'token_hash' => hash('sha256', $token),
                'expires_at' => now()->addHours(72),
            ]);
        });

        return response()->json([
            'data' => [
                'invitation' => new OrganizationInvitationResource($invitation),
                'accept_url' => URL::to('/invitations/accept').'?token='.urlencode($token),
            ],
        ], 201);
    }

    public function reissue(Organization $organization, OrganizationInvitation $invitation): JsonResponse
    {
        $this->authorizeAdminAccess();
        $token = Str::random(64);
        $invitation = DB::transaction(function () use ($organization, $invitation, $token): OrganizationInvitation {
            $lockedOrganization = Organization::query()->whereKey($organization->id)->lockForUpdate()->firstOrFail();
            abort_unless($lockedOrganization->status === 'active', 409, 'Only active organizations can receive invitations.');
            $lockedInvitation = OrganizationInvitation::query()->whereKey($invitation->id)->lockForUpdate()->firstOrFail();
            abort_unless($lockedInvitation->organization_id === $organization->id, 404);
            abort_if($lockedInvitation->accepted_at !== null, 409, 'Accepted invitations cannot be reissued.');

            $lockedInvitation->update([
                'token_hash' => hash('sha256', $token),
                'expires_at' => now()->addHours(72),
                'revoked_at' => null,
            ]);

            return $lockedInvitation->refresh();
        });

        return response()->json([
            'data' => [
                'invitation' => new OrganizationInvitationResource($invitation->refresh()),
                'accept_url' => URL::to('/invitations/accept').'?token='.urlencode($token),
            ],
        ]);
    }

    public function destroy(Organization $organization, OrganizationInvitation $invitation): JsonResponse
    {
        $this->authorizeAdminAccess();
        DB::transaction(function () use ($organization, $invitation): void {
            $lockedInvitation = OrganizationInvitation::query()->whereKey($invitation->id)->lockForUpdate()->firstOrFail();
            abort_unless($lockedInvitation->organization_id === $organization->id, 404);
            abort_if($lockedInvitation->accepted_at !== null, 409, 'Accepted invitations cannot be revoked.');

            if ($lockedInvitation->revoked_at === null) {
                $lockedInvitation->update(['revoked_at' => now()]);
            }
        });

        return response()->json(['message' => 'Invitation revoked.']);
    }

    private function authorizeAdminAccess(): void
    {
        $user = request()->user();
        abort_unless($user?->account_type === 'staff' && $user?->status === 'active'
            && strtolower(str_replace(' ', '_', (string) $user?->role)) === 'super_admin', 403);
    }
}
