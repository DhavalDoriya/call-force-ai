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
        $filters = $request->validate([
            'status' => ['sometimes', 'in:active,inactive'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'sort_by' => ['sometimes', 'in:name,price_minor,credits,sort_order,status,created_at'],
            'sort_dir' => ['sometimes', 'in:asc,desc'],
        ]);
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
