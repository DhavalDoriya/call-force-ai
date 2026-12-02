<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\Api\V1\WalletResource;
use App\Http\Resources\Api\V1\WalletTransactionResource;
use App\Models\Organization;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\ValidationException;

class WalletController extends Controller
{
    public function show(Request $request): WalletResource
    {
        $organization = $this->organizationForRequest($request);
        $wallet = Wallet::query()->firstOrCreate(['organization_id' => $organization->id]);

        return new WalletResource($wallet);
    }

    public function transactions(Request $request): AnonymousResourceCollection
    {
        $organization = $this->organizationForRequest($request);
        $filters = $request->validate([
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'sort_by' => ['sometimes', 'in:created_at,type,credits_delta,balance_after'],
            'sort_dir' => ['sometimes', 'in:asc,desc'],
        ]);

        return WalletTransactionResource::collection(WalletTransaction::query()
            ->where('organization_id', $organization->id)
            ->orderBy($filters['sort_by'] ?? 'created_at', $filters['sort_dir'] ?? 'desc')->orderBy('id')
            ->paginate($filters['per_page'] ?? 10));
    }

    private function organizationForRequest(Request $request): Organization
    {
        abort_unless($request->user()?->account_type === 'organization' && $request->user()?->status === 'active', 403);

        $organizations = Organization::query()->whereHas('users', fn (Builder $builder) => $builder
            ->where('user_id', $request->user()->id)
            ->where('status', 'active')
            ->whereIn('role', ['owner', 'admin']));

        if ($request->filled('organization_id')) {
            return $organizations->whereKey($request->string('organization_id')->toString())->firstOrFail();
        }

        $organizationCount = $organizations->count();
        if ($organizationCount === 0) {
            abort(404);
        }
        if ($organizationCount !== 1) {
            throw ValidationException::withMessages([
                'organization_id' => ['Choose one of your organizations to view its wallet.'],
            ]);
        }

        return $organizations->firstOrFail();
    }
}
