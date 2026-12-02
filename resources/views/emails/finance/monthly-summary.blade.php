<x-mail::message>
# Finance summary for {{ $period }}

| Currency | Calls | Revenue | Cost | Profit / loss |
|:--|--:|--:|--:|--:|
@foreach ($totals as $total)
| {{ $total['currency'] }} | {{ number_format($total['call_count']) }} | {{ number_format($total['revenue_minor'] / 100, 2) }} | {{ number_format($total['cost_minor'] / 100, 2) }} | {{ number_format($total['profit_minor'] / 100, 2) }} |
@endforeach

All values are reported in the currency shown. Amounts use integer minor units in the ledger.

Thanks,<br>
{{ config('app.name') }}
</x-mail::message>
