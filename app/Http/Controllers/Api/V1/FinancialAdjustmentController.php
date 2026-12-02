<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\StoreFinancialAdjustmentRequest;
use App\Http\Resources\Api\V1\FinancialAdjustmentResource;
use App\Models\FinancialAdjustment;
use App\Services\FinancialAdjustmentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class FinancialAdjustmentController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'organization_id' => ['sometimes', 'uuid', 'exists:organizations,id'],
            'target_type' => ['sometimes', 'in:call_ledger_entry,wallet,payment'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
        ]);
        $query = FinancialAdjustment::query()->with('organization:id,name')->latest();

        foreach (['organization_id', 'target_type'] as $field) {
            if (isset($filters[$field])) {
                $query->where($field, $filters[$field]);
            }
        }

        return FinancialAdjustmentResource::collection($query->paginate($filters['per_page'] ?? 10));
    }

    public function store(StoreFinancialAdjustmentRequest $request, FinancialAdjustmentService $adjustments): JsonResponse
    {
        $adjustment = $adjustments->create($request->validated(), $request->user());

        return (new FinancialAdjustmentResource($adjustment->load('organization:id,name')))
            ->response()->setStatusCode(201);
    }
}
