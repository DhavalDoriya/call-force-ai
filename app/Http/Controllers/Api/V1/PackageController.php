<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\IndexPackageRequest;
use App\Http\Requests\Api\V1\StorePackageRequest;
use App\Http\Requests\Api\V1\UpdatePackageRequest;
use App\Http\Resources\Api\V1\PackageResource;
use App\Models\Package;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;

class PackageController extends Controller
{
    public function index(IndexPackageRequest $request): AnonymousResourceCollection
    {
        $filters = $request->validated();
        $query = Package::query();

        if (isset($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        $sortBy = $filters['sort_by'] ?? 'sort_order';
        $sortDirection = $filters['sort_dir'] ?? 'asc';

        return PackageResource::collection($query->orderBy($sortBy, $sortDirection)->orderBy('id')
            ->paginate($filters['per_page'] ?? 10));
    }

    public function available(Request $request): AnonymousResourceCollection
    {
        return PackageResource::collection(Package::query()->where('status', 'active')
            ->orderBy('sort_order')->orderBy('name')->get());
    }

    public function store(StorePackageRequest $request): JsonResponse
    {
        $package = Package::query()->create($request->validated());

        return (new PackageResource($package))->response()->setStatusCode(Response::HTTP_CREATED);
    }

    public function show(Package $package): PackageResource
    {
        return new PackageResource($package);
    }

    public function update(UpdatePackageRequest $request, Package $package): PackageResource
    {
        $package->update($request->validated());

        return new PackageResource($package->refresh());
    }

    public function destroy(Package $package): Response
    {
        $package->delete();

        return response()->noContent();
    }
}
