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

        return WalletTransactionResource::collection(WalletTransaction::query()
            ->where('organization_id', $organization->id)->latest()
            ->paginate(min(max($request->integer('per_page', 25), 1), 100)));
    }

    private function organizationForRequest(Request $request): Organization
    {
        abort_unless($request->user()?->account_type === 'organization' && $request->user()?->status === 'active', 403);

        $organizations = Organization::query()->whereHas('users', fn (Builder $builder) => $builder
            ->where('user_id', $request->user()->id)->where('status', 'active'));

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
