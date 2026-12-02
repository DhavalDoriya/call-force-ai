<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\CreateCheckoutSessionRequest;
use App\Http\Resources\Api\V1\PaymentResource;
use App\Models\Organization;
use App\Models\Package;
use App\Models\Payment;
use App\Services\PaymentService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PaymentController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        abort_unless($request->user()?->account_type === 'organization' && $request->user()?->status === 'active', 403);
        $organizationIds = $this->organizationIds($request);
        $query = Payment::query()->whereIn('organization_id', $organizationIds)->latest();

        if ($request->filled('organization_id')) {
            $query->where('organization_id', $request->string('organization_id')->toString());
        }

        return PaymentResource::collection($query->paginate(min(max($request->integer('per_page', 25), 1), 100)));
    }

    public function checkout(CreateCheckoutSessionRequest $request, PaymentService $payments): JsonResponse
    {
        abort_unless($request->user()?->account_type === 'organization' && $request->user()?->status === 'active', 403);
        $adminOrganizations = Organization::query()->whereHas('users', fn ($query) => $query
            ->where('user_id', $request->user()->id)->where('status', 'active')->whereIn('role', ['owner', 'admin']));
        if ($request->validated('organization_id') !== null) {
            $organization = $adminOrganizations->whereKey($request->validated('organization_id'))->firstOrFail();
        } elseif ($adminOrganizations->count() === 1) {
            $organization = $adminOrganizations->firstOrFail();
        } else {
            throw ValidationException::withMessages(['organization_id' => ['Checkout requires one active organization owner or admin membership.']]);
        }
        $package = Package::query()->whereKey($request->validated('package_id'))
            ->where('status', 'active')->firstOrFail();

        try {
            $result = $payments->startCheckout($organization, $package, $request->validated('idempotency_key'));
        } catch (RuntimeException $exception) {
            return response()->json(['message' => $exception->getMessage()], 422);
        }

        return response()->json([
            'data' => [
                'payment' => new PaymentResource($result['payment']),
                'checkout_url' => $result['checkout_url'],
            ],
        ], 201);
    }

    public function show(Request $request, Payment $payment): PaymentResource
    {
        abort_unless($request->user()->organizations()
            ->where('organizations.id', $payment->organization_id)
            ->wherePivot('status', 'active')->exists(), 404);

        return new PaymentResource($payment);
    }

    public function webhook(Request $request, string $provider, PaymentService $payments): JsonResponse
    {
        try {
            $signature = $request->header($payments->signatureHeader($provider));

            if (! is_string($signature)) {
                return response()->json(['message' => 'Missing payment provider signature.'], 400);
            }

            $result = $payments->processWebhook($provider, $request->getContent(), $signature);
        } catch (RuntimeException|InvalidArgumentException $exception) {
            Log::warning('Payment webhook rejected.', ['provider' => $provider, 'reason' => $exception->getMessage()]);

            return response()->json(['message' => 'Payment webhook could not be verified.'], 400);
        }

        return response()->json(['data' => $result]);
    }

    public function adminIndex(Request $request): AnonymousResourceCollection
    {
        $query = $this->adminPaymentQuery($request)->with('organization:id,name');

        return PaymentResource::collection($query->latest()->paginate(min(max($request->integer('per_page', 25), 1), 100)));
    }

    public function adminExport(Request $request): StreamedResponse
    {
        $query = $this->adminPaymentQuery($request)->with('organization:id,name')->orderBy('id');

        return response()->streamDownload(function () use ($query): void {
            $output = fopen('php://output', 'w');
            fputcsv($output, ['Payment ID', 'Organization', 'Package', 'Status', 'Provider', 'Amount minor', 'Currency', 'Credits', 'Paid at', 'Created at']);

            $query->chunkById(500, function ($payments) use ($output): void {
                foreach ($payments as $payment) {
                    fputcsv($output, array_map($this->spreadsheetSafe(...), [
                        $payment->id,
                        $payment->organization?->name ?? '',
                        $payment->package_name,
                        $payment->status,
                        $payment->provider,
                        (string) $payment->amount_minor,
                        $payment->currency,
                        (string) $payment->credits,
                        $payment->paid_at?->toISOString() ?? '',
                        $payment->created_at?->toISOString() ?? '',
                    ]));
                }
            });

            fclose($output);
        }, 'payments.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    private function adminPaymentQuery(Request $request): Builder
    {
        $role = strtolower(str_replace(' ', '_', (string) $request->user()?->role));
        abort_unless($request->user()?->account_type === 'staff'
            && $request->user()?->status === 'active'
            && in_array($role, ['super_admin', 'finance'], true), 403);

        $filters = $request->validate([
            'organization_id' => ['sometimes', 'uuid', 'exists:organizations,id'],
            'status' => ['sometimes', 'in:pending,paid,failed,refunded'],
            'provider' => ['sometimes', 'string', 'max:32'],
            'from' => ['sometimes', 'date'],
            'to' => ['sometimes', 'date', 'after_or_equal:from'],
        ]);
        $query = Payment::query();

        foreach (['organization_id', 'status', 'provider'] as $field) {
            if (isset($filters[$field])) {
                $query->where($field, $filters[$field]);
            }
        }
        if (isset($filters['from'])) {
            $from = Carbon::parse($filters['from'], (string) config('app.timezone'))->startOfDay()->utc();
            $query->where('created_at', '>=', $from);
        }
        if (isset($filters['to'])) {
            $to = Carbon::parse($filters['to'], (string) config('app.timezone'))->endOfDay()->utc();
            $query->where('created_at', '<=', $to);
        }

        return $query;
    }

    private function spreadsheetSafe(string $value): string
    {
        $text = $value;

        return preg_match('/^[=+@\-]/', $text) === 1 ? "'{$text}" : $text;
    }

    /** @return array<int, string> */
    private function organizationIds(Request $request): array
    {
        $query = Organization::query()->whereHas('users', fn ($builder) => $builder
            ->where('user_id', $request->user()->id)->where('status', 'active'));
        if ($request->filled('organization_id')) {
            $organizationId = $request->string('organization_id')->toString();
            abort_unless($query->whereKey($organizationId)->exists(), 404);

            return [$organizationId];
        }

        return $query->pluck('organizations.id')->all();
    }
}
