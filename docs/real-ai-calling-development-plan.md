# Real AI Calling Agent: Future Development Plan

**Status:** Planning document; no live telephony or AI provider is connected yet.
**Purpose:** Guide a future implementation that replaces the demo fake dialer with real outbound AI calls while keeping wallet and finance records accurate.

## Current state

Campaign execution currently uses `FakeDialer`. It simulates an outcome and duration; it does not place phone calls, run an AI conversation, or receive a provider invoice. The current configurable demo defaults are:

| Setting | Default | Meaning today |
|---|---:|---|
| `CAMPAIGN_CREDITS_PER_ANSWERED_CALL` | 1 credit | Wallet debit for a normally ended/answered call |
| `CAMPAIGN_COST_PER_STARTED_MINUTE_MINOR` | 250 minor units | Estimated cost of ₹2.50 per started minute |
| `CAMPAIGN_REVENUE_PER_ANSWERED_CALL_MINOR` | 1000 minor units | Finance revenue of ₹10 per answered call |

Money values are stored in minor currency units (100 paise = ₹1). An unanswered, declined, or failed simulated call currently has no credit debit or finance cost. These rules are demo policy, not provider pricing. Keep the distinction clear when presenting wallet credits, customer charges, and platform costs.

## Desired result

An organization can launch a campaign and have a configured voice agent call a contact through a real telephony provider. The agent conducts a real-time spoken conversation using an AI voice service, ends or transfers the call according to its configuration, and the platform records the outcome, duration, provider usage, AI usage, customer charge, and wallet transaction exactly once.

## Decisions to make before implementation

Record these as explicit product and operations decisions before enabling live calls:

1. **Markets and call direction:** countries, outbound-only or inbound too, permitted destinations, and local caller-ID requirements.
2. **Telephony provider:** API/webhook support, real-time audio streaming, supported countries, caller ID provisioning, concurrency, failure callbacks, recording controls, and detailed usage records.
3. **Voice AI approach:** a speech-to-speech real-time voice API, or a pipeline of speech recognition, language model, and text-to-speech. Compare latency, language/voice quality, interruption handling, tools, retention, and cost.
4. **Agent behavior:** supported languages, prompt and knowledge sources, business hours, escalation/transfer rules, maximum call duration, and what to do when the AI or network fails.
5. **Customer pricing:** whether credits represent an answered call, a minute, or a bundle of minutes; how partial minutes, transfers, retries, and failed calls are treated; and the advertised package price.
6. **Privacy and compliance:** consent and lawful basis, required disclosures, do-not-call handling, recording/transcript retention, deletion requests, data residency, and country-specific calling rules. Get jurisdiction-specific legal review before live traffic.
7. **Operations:** expected call volume, concurrency, spend limits, support ownership, incident response, and invoice reconciliation.

Do not assume the existing ₹2.50/minute estimate covers both phone and AI usage. Obtain current provider quotes/rate cards for the chosen destinations and languages, and validate them with a small controlled pilot.

## Proposed call flow

1. Validate campaign status, organization permissions, destination, calling window, consent/suppression status, agent configuration, wallet policy, and available spend limit.
2. Create a call attempt and claim an organization concurrency slot idempotently.
3. Start the provider call with a unique internal call ID as metadata. Keep credentials server-side and use signed webhook verification.
4. On answer, connect the provider audio stream to the AI session. Pass only the agent instructions and necessary contact context. Handle silence, interruption, transfer, hang-up, and provider/AI errors explicitly.
5. Receive provider status and usage callbacks. Treat callbacks as retryable and possibly out of order; verify signatures, deduplicate event IDs, and reconcile final status before releasing the call slot.
6. Persist call outcome, duration, provider usage, AI usage, and relevant external IDs. Store recordings/transcripts only if enabled and approved, with defined access and retention controls.
7. Calculate the final customer debit and internal cost under the versioned pricing rules. In one database transaction, write the ledger, wallet transaction, and balance change. Ensure retries and duplicate callbacks cannot charge twice.
8. Update contact/campaign progress, schedule eligible retries, and expose a support trail for failed or disputed calls.

## Cost and credit model

Maintain three separate concepts:

- **Customer credits charged:** product-defined units deducted from the organization wallet.
- **Customer revenue:** money earned under the package/usage pricing policy.
- **Platform cost:** actual telephony usage plus AI usage and any applicable taxes, fees, or transfer charges.

For each completed call, calculate:

```text
platform_cost = telephony_cost + AI_cost + other_direct_provider_costs
gross_profit = customer_revenue - platform_cost
margin_percent = gross_profit / customer_revenue * 100  (when revenue > 0)
```

Use actual provider usage records where available, including destination-specific rates and billing increments. Keep estimates provisional until reconciled. If providers report different currencies, preserve the original amount and currency and record the exchange rate and conversion timestamp used for reporting. Store monetary values as integer minor units; avoid floating-point money calculations.

The business must choose a customer-credit rule. A simple initial policy could debit credits based on billable connected duration, rounded using a clearly disclosed billing increment, with a minimum charge. Another option is a fixed number of credits per successfully answered call. Do not silently mix these policies. Version and snapshot the applicable rule/rates on the call ledger so later rate changes do not rewrite history. Define whether authorization/reservation happens before dialing and how unused reserved credits are released after final usage is known.

Before launch, validate that package revenue per expected usage covers expected provider costs, payment fees, support/refund allowance, and desired margin. Add per-organization and platform-wide spend caps so unexpected usage cannot create uncontrolled losses.

## Implementation phases

### Phase 1: Provider and product discovery

- Choose target markets, provider(s), AI approach, calling policy, and credit/pricing policy.
- Collect current price sheets and document sample cost calculations for representative destinations and durations.
- Confirm provider support for streaming, webhook signatures, call status, usage detail, caller IDs, and required privacy controls.
- Define pilot limits, success metrics, operational owner, and a rollback switch.

**Deliverable:** approved architecture and rate/pricing decision record.

### Phase 2: Domain model and safety foundation

- Define provider-neutral contracts for starting calls, ending calls, streaming/audio sessions, and interpreting provider events.
- Add provider call/session IDs, event deduplication, usage records, cost components, pricing version, and reconciliation status where the existing schema needs them.
- Add campaign/organization controls for allowed destinations, calling windows, concurrency, max duration, daily spend, and emergency stop.
- Add explicit suppression/consent status and audit trail appropriate to the chosen jurisdictions.
- Keep secrets encrypted and out of frontend/API responses; support key rotation and separate test/live configuration.

**Deliverable:** migrations, domain contracts, configuration, and documented failure states without enabling real calls by default.

### Phase 3: Telephony adapter

- Implement one provider adapter behind the provider-neutral interface.
- Add signed webhook endpoints, event deduplication, retry-safe state transitions, timeout handling, and reconciliation for missed callbacks.
- Enforce callback-to-call ownership and never trust an incoming provider ID without matching it to a known call.
- Preserve the fake dialer as an injectable adapter for local development and deterministic tests.

**Deliverable:** test-mode calls with status, duration, and usage callbacks correctly reflected in the app.

### Phase 4: Real-time AI conversation

- Implement the selected real-time audio connection and agent session lifecycle.
- Support prompt versioning, context limits, transfer/escalation, interruption handling, and safe call termination.
- Capture model/voice identifiers and usage totals for cost attribution.
- Add explicit timeout/fallback behavior if the AI stream disconnects or exceeds latency/error limits.

**Deliverable:** internal test calls completing a controlled conversation with traceable AI usage.

### Phase 5: Billing, reconciliation, and admin visibility

- Implement the approved credit debit/reservation policy and immutable per-call billing ledger.
- Record customer revenue separately from actual provider and AI costs.
- Reconcile estimated usage with provider usage reports/invoices and support adjustments through existing adjustment/reversal patterns.
- Show cost components, credits charged, pricing version, and reconciliation status to authorized finance staff; avoid exposing provider secrets to support/organization users.
- Add alerts for budget thresholds, abnormal cost, webhook failures, and unreconciled calls.

**Deliverable:** auditable call-level billing and finance reports that can explain every balance change.

### Phase 6: Pilot and gradual launch

- Run sandbox tests, then a small internal allowlisted pilot with strict concurrency, destination, duration, and spend caps.
- Compare app usage against provider records and invoices; resolve discrepancies before expanding.
- Test pause/stop, duplicate/out-of-order callbacks, worker restarts, no-answer, transfer, opt-out, and emergency disable paths.
- Gradually expand limits only after quality, cost, and compliance reviews pass. Keep a configuration switch that disables live dialing and falls back to the fake adapter outside the pilot.

**Deliverable:** pilot review with measured call quality, cost per connected minute/call, margin, failure rates, and rollout decision.

## Verification checklist for implementation

- Duplicate and out-of-order provider webhooks never create duplicate calls, credits, or ledger entries.
- Unknown or invalidly signed callbacks are rejected and audited.
- Every call attempt reaches a consistent terminal state and releases its concurrency slot, including timeout and worker-crash recovery.
- Campaign pause/stop and emergency disable prevent new outbound calls; already active calls follow a documented settlement policy.
- No wallet balance goes negative; reservations, debits, refunds, and reversals reconcile to immutable transactions.
- Actual provider and AI usage can be traced back to the internal call and reported in the correct currency.
- Spend caps stop new calls before exceeding the configured threshold.
- Authorization, tenant isolation, secret handling, retention, suppression, and audit logging are covered.
- The fake adapter remains usable for tests and development without provider credentials.

## Relationship to existing project scope

The existing product blueprint intentionally describes simulated calling. This document is a future extension plan; it does not mean live telephony or AI behavior is implemented or enabled. When development starts, update the PRD scope and acceptance criteria to reflect the selected provider, AI stack, markets, and billing policy.
