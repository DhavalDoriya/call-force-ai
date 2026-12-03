<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\IndexAuditLogRequest;
use App\Models\AuditLog;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;

class AuditLogController extends Controller
{
    public function index(IndexAuditLogRequest $request): AnonymousResourceCollection
    {
        $filters = $request->validated();

        $query = AuditLog::query()->with('user:id,name,email');
        foreach (['action', 'entity_type', 'entity_id', 'user_id'] as $field) {
            if (isset($filters[$field])) {
                $query->where($field, $filters[$field]);
            }
        }
        if (isset($filters['from'])) {
            $query->whereDate('created_at', '>=', $filters['from']);
        }
        if (isset($filters['to'])) {
            $query->whereDate('created_at', '<=', $filters['to']);
        }
        if (isset($filters['actor'])) {
            $actor = trim($filters['actor']);
            $query->whereHas('user', fn ($builder) => $builder->where('name', 'like', "%{$actor}%")
                ->orWhere('email', 'like', "%{$actor}%"));
        }

        return JsonResource::collection($query
            ->orderBy($filters['sort_by'] ?? 'created_at', $filters['sort_dir'] ?? 'desc')
            ->orderBy('id')->paginate($filters['per_page'] ?? 10));
    }
}
