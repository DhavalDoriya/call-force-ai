<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\OrganizationInvitationResource;
use App\Models\Organization;
use App\Models\OrganizationInvitation;
use App\Models\OrganizationUser;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class OrganizationUserController extends Controller
{
    public function index(Organization $organization): JsonResponse
    {
        $this->authorizeStaffAccess(false);
        $members = OrganizationUser::query()->with('user:id,name,email,status')
            ->where('organization_id', $organization->id)->orderBy('created_at')->get()
            ->map(fn (OrganizationUser $membership): array => [
                'id' => $membership->user_id,
                'name' => $membership->user?->name,
                'email' => $membership->user?->email,
                'status' => $membership->user?->status,
                'role' => $membership->role,
                'membership_status' => $membership->status,
                'created_at' => $membership->created_at?->toISOString(),
            ]);
        $invitations = OrganizationInvitation::query()->where('organization_id', $organization->id)
            ->whereNull('accepted_at')->whereNull('revoked_at')->where('expires_at', '>', now())
            ->latest()->get();

        return response()->json([
            'data' => [
                'members' => $members,
                'invitations' => OrganizationInvitationResource::collection($invitations),
            ],
        ]);
    }

    public function destroy(Organization $organization, User $user): JsonResponse
    {
        $this->authorizeStaffAccess(true);
        $revoked = DB::transaction(function () use ($organization, $user): bool {
            Organization::query()->whereKey($organization->id)->lockForUpdate()->firstOrFail();
            $membership = OrganizationUser::query()->where('organization_id', $organization->id)
                ->where('user_id', $user->id)->lockForUpdate()->first();
            abort_if($membership === null, 404);

            $activeAdministrators = OrganizationUser::query()->where('organization_id', $organization->id)
                ->where('status', 'active')->whereIn('role', ['owner', 'admin'])->count();

            if (in_array($membership->role, ['owner', 'admin'], true) && $activeAdministrators <= 1) {
                return false;
            }

            $membership->update(['status' => 'inactive']);

            return true;
        });

        if (! $revoked) {
            return response()->json(['message' => 'An organization must retain at least one active administrator.'], 409);
        }

        return response()->json(['message' => 'Organization access was revoked.']);
    }

    private function authorizeStaffAccess(bool $adminOnly): void
    {
        $user = request()->user();
        $role = strtolower(str_replace(' ', '_', (string) $user?->role));
        $allowedRoles = $adminOnly ? ['super_admin'] : ['super_admin', 'support'];

        abort_unless($user?->account_type === 'staff' && $user?->status === 'active'
            && in_array($role, $allowedRoles, true), 403);
    }
}
