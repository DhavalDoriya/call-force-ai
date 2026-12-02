<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Resources\Json\JsonResource;

class AuditLogController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'action' => ['sometimes', 'string', 'max:100'],
            'entity_type' => ['sometimes', 'string', 'max:255'],
            'entity_id' => ['sometimes', 'uuid'],
            'user_id' => ['sometimes', 'uuid', 'exists:users,id'],
            'actor' => ['sometimes', 'string', 'max:255'],
            'from' => ['sometimes', 'date'],
            'to' => ['sometimes', 'date', 'after_or_equal:from'],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'sort_by' => ['sometimes', 'in:created_at,action,entity_type'],
            'sort_dir' => ['sometimes', 'in:asc,desc'],
        ]);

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
