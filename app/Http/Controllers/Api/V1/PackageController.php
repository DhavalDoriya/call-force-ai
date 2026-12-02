<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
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
    public function index(Request $request): AnonymousResourceCollection
    {
        $query = Package::query();

        if ($request->filled('status')) {
            $query->where('status', $request->string('status')->toString());
        }

        return PackageResource::collection($query->orderBy('sort_order')->orderBy('name')
            ->paginate(min(max($request->integer('per_page', 25), 1), 100)));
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
