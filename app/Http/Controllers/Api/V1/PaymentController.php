<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\V1\CreateCheckoutSessionRequest;
use App\Http\Resources\Api\V1\PaymentResource;
use App\Models\Organization;
use App\Models\Package;
use App\Models\Payment;
use App\Services\PaymentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Log;
use InvalidArgumentException;
use RuntimeException;

class PaymentController extends Controller
{
    public function index(Request $request): AnonymousResourceCollection
    {
        $organization = Organization::query()->whereHas('users', fn ($query) => $query
            ->where('user_id', $request->user()->id)->where('status', 'active'))
            ->firstOrFail();

        return PaymentResource::collection(
            Payment::query()->where('organization_id', $organization->id)
                ->latest()->paginate(min(max($request->integer('per_page', 25), 1), 100)),
        );
    }

    public function checkout(CreateCheckoutSessionRequest $request, PaymentService $payments): JsonResponse
    {
        $organization = Organization::query()->whereKey($request->validated('organization_id'))
            ->whereHas('users', fn ($query) => $query->where('user_id', $request->user()->id)->where('status', 'active'))
            ->firstOrFail();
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
}
