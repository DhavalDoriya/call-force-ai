# Call Force AI Admin Platform — Product Requirements Document

**Status:** Development blueprint
**Assignment deadline:** Thursday, 3 December 2026
**Audience:** Developer and practical-assignment reviewer
**Source of truth:** [`base.md`](base.md); [`resources.md`](resources.md) provides implementation recommendations.

## 1. Product Summary

Call Force AI is an administrative platform for the staff of a fictional AI calling service. Businesses (organizations) own voice-agent configurations, purchase credit packages, and run outbound campaigns. Staff use the admin panel to manage organizations, agents, packages, payments, call finance, and campaigns.

This assignment simulates calling. It does not build AI voice generation, real telephone calls, SIP infrastructure, or a telephony-provider integration. Campaign jobs use a fake dialer that produces realistic call outcomes.

The system consists of a Laravel REST API and a Laravel-integrated React application built with TypeScript and Vite. Staff and organization users authenticate through the API. Authorization must be enforced by Laravel on every protected request; frontend visibility is only a usability measure.

## 2. Goals and Success Criteria

### 2.1 Goals

- Provide secure staff access with Super Admin, Finance, and Support roles.
- Let staff manage organizations, agents, packages, payments, and finance records.
- Let organization users purchase packages and manage their own campaigns.
- Keep payment, wallet, call, and finance records consistent under retries and duplicate events.
- Process campaigns asynchronously with effective pause, resume, stop, and concurrency controls.
- Demonstrate usable server-side filtering, pagination, exports, seeded data, and automated tests.

### 2.2 Assignment acceptance criteria

- All required features in `base.md` have an implemented API and usable UI workflow, except the fake dialer replaces real calling.
- A duplicate Stripe event cannot credit an organization twice.
- Staff permissions are enforced on API routes, including direct requests that bypass the UI.
- Campaign pause and stop prevent subsequent queued contacts from dialing; concurrency and uniqueness constraints hold under competing requests.
- Seeders create at least 50 organizations, 200 agents, and 20,000 calls/finance ledger entries, with realistic profitable and loss-making records and a few campaigns.
- Required feature tests cover role permissions, webhook idempotency, finance totals, and campaign pause/stop.
- README provides setup in fewer than 10 commands, test logins, project decisions, and a `.env.example` without real credentials.
- Submission includes meaningful incremental commits and a five-minute walkthrough recording.

## 3. Users, Roles, and Authorization

### 3.1 User groups

| User | Purpose | Data boundary |
|---|---|---|
| Super Admin | Full platform administration and access management | All platform data |
| Finance | Payments, packages as needed for finance operations, wallets, and finance reporting | Financial data and permitted read-only business context |
| Support | Organization, agent, and campaign support operations | Operational data; no finance secrets or finance mutations |
| Organization Owner/Admin | Purchase packages and manage the organization’s agents and campaigns | Their organization only |
| Organization Member | View allowed organization information and campaigns | Their organization only, with restricted mutations |

The three staff roles are required by the assignment. Organization roles are included to support the explicit organization purchase and campaign-creation workflows. They are not additional staff roles.

### 3.2 Permission principles

- Deny access unless a route has an explicit authorization rule.
- Check both the user’s permission and the target organization boundary on every organization-facing request.
- Super Admin may manage staff roles and platform configuration.
- Finance may view payment and finance data and export reports; it cannot manage staff accounts or change call/campaign configuration.
- Support may manage operational organizations, agents, and campaigns according to assigned permissions; it cannot view gateway secrets or alter financial records.
- Organization Owner/Admin can manage their organization’s allowed agents, package checkout, wallet views, and campaigns. They cannot access another organization by changing an ID.
- Organization Member is read-only unless a specific permission is granted.
- The UI may hide unauthorized navigation/actions, but APIs must still reject unauthorized calls.
- Record high-impact administrative changes in the audit log when that feature is included.

### 3.3 Minimum permission matrix

This matrix is the default assignment policy. Permission names may differ in code, but behavior must match it.

| Capability | Super Admin | Finance | Support | Org Owner/Admin | Org Member |
|---|---:|---:|---:|---:|---:|
| View platform dashboard | Yes | Finance metrics | Operational metrics | No | No |
| Use role/permission-protected features | Yes | Yes | Yes | Yes | Yes (read-only scope) |
| View organizations | All | Read-only | All | Own only | Own only |
| Create/edit/deactivate organizations | Yes | No | Yes | No | No |
| Manage agents | Yes | No | Yes | Read-only, own organization | Read-only, own organization |
| Manage packages | Yes | No | No | No | No |
| View packages and purchase history | Yes | Yes | No | Own organization | Own organization read-only |
| View payment/finance reports and export | Yes | Yes | No | Own payment history only | Own payment history only |
| Change gateway settings or wallet balance | Yes | No | No | No | No |
| Create/control campaigns | Yes | No | Support control | Own organization | No |
| View audit log | Yes | No | No | No | No |

Finance should receive organization names/IDs needed to interpret finance reports, but not editable operational access. Support should not see payment amounts, wallet transaction details, or gateway configuration unless a specific support need is introduced and explicitly permissioned.
Organization detail responses are permission-shaped: Support sees organization profile, agents, and operational campaign context; Finance/Super Admin may see wallet/payment details; organization users see only their own allowed fields.

## 4. Scope

### 4.1 Required

- Staff authentication and three staff roles with API authorization.
- Dashboard KPIs and monthly revenue-versus-cost chart.
- Organization CRUD, status actions, search, server-side filters/pagination, feature filters, bulk actions, CSV export, and detail data.
- Agent management and filters.
- Package management and purchase history.
- Organization package checkout using Stripe test mode; verified, idempotent webhook wallet crediting.
- Encrypted gateway secrets that are never fully exposed by APIs.
- Per-call finance ledger, organization totals, margin, profit/loss filtering, and CSV export.
- Campaign creation, CSV/Excel import, row validation, deduplication, contact cap, queued fake dialer, attempts/duration/statuses, progress, pause/resume/stop, active-campaign rules, history filters, and campaign report export.
- Demo seed data at the required scale and the specified feature tests.
- README, `.env.example`, incremental Git history, and five-minute walkthrough.

### 4.2 Out of scope

- Actual AI speech/conversation processing.
- Real outbound or inbound calls, SIP account provisioning, carrier connectivity, or telephony billing APIs.
- Production payment processing. Stripe is test mode only.
- Real business, customer, phone, payment, or credential data.

### 4.3 Bonus after required acceptance

These must not delay required features: expanded audit-log UI, admin two-factor authentication, and a queued monthly finance email.

## 5. Functional Requirements

### 5.1 Authentication and staff access

- Staff can sign in, sign out, and retrieve their current identity and permissions.
- Organization users have a separate account type and can access only their organization’s permitted functions.
- Organization Owner/Admin accounts are provisioned by Super Admin through an invitation; acceptance is single-use and expires after 72 hours, sets the password, and activates the membership. Super Admin may revoke/reissue it. Show the generated invitation URL to staff for copying; external email delivery is out of scope. Public self-registration is out of scope.
- Inactive accounts cannot authenticate or continue using protected API access.
- Passwords are hashed. Because React is served by the Laravel application, use Sanctum’s stateful, cookie-based SPA authentication with CSRF protection; do not persist bearer tokens in browser local storage.
- The project must document test accounts for each required staff role and organization access.
- Staff invitation creation is restricted to Super Admin; Support cannot assign membership or role access.

### 5.2 Dashboard

Show active and inactive organization counts, active agent count, calls this month, revenue, cost, and profit. “Calls this month” counts call attempts started in the current calendar month in the configured application timezone; suspended organizations are reported separately if shown. Show the last 12 calendar months of revenue-versus-cost data. Dashboard totals must come from database aggregates over the relevant source records and avoid loading all rows into application memory.

### 5.3 Organizations

- List with server-side pagination, text search, status, date range, and SMS/call-transfer/caller-memory feature filters.
- Create, view, edit, activate/deactivate, soft-delete, perform supported bulk actions, and export the filtered result to CSV.
- Bulk actions are activate, deactivate, and soft-delete; require confirmation for soft-delete and return per-organization outcomes.
- Detail view shows organization profile, agents, wallet balance, and transaction history.
- Soft-deleted organizations are excluded by default and cannot start new work. Historical financial records remain available to authorized staff.
- Validate unique organization code/slug, required contact fields, status, feature flags, currency, and concurrency limit.

### 5.4 Agents

- List and filter by organization, status, inbound/outbound direction, and SIP/web call type.
- Create and edit name, organization, phone, voice identifiers, supported languages, direction, call type, status, caller-memory setting, and call-transfer configuration.
- Validate that referenced organization and phone belong together and that call-transfer configuration is valid when enabled.
- Do not allow an agent to be deleted or disabled in a way that silently corrupts active campaigns; return a clear conflict or require the campaign to be ended first.

### 5.5 Packages, payments, and wallets

- Staff can create, edit, activate/deactivate, and list packages with name, price, currency, credits, optional validity, and description.
- Preserve the package name, price, currency, and credit amount as snapshots on a purchase.
- Organization users can view active packages, initiate Stripe Checkout in test mode, and view their payment history and wallet transactions.
- A verified successful webhook marks the payment paid and credits the wallet atomically.
- Credit only when the verified Stripe event matches the locally stored checkout session, amount, currency, organization, and package snapshot; quarantine mismatches without crediting.
- Failed or unsupported events do not credit the wallet. Duplicate event delivery is safe and observable.
- Gateway credentials are encrypted at rest. Responses disclose only provider, environment, active status, and safe key metadata such as last four characters.
- Super Admin can configure or rotate Stripe test credentials through a protected gateway-settings endpoint; writes accept a new secret, while reads never return it.
- Wallet mutations always create an immutable wallet transaction in the same database transaction as the balance update.

### 5.6 Finance

- Per-call ledger includes organization, agent, call, cost, revenue, profit/loss, currency, credits charged, and date.
- Provide server-side filters for organization, agent, call status, and date range, plus pagination and CSV export.
- Organization-wise totals include revenue, cost, profit, and margin percentage rounded to two decimal places.
- Provide profit-only and loss-only filters. Profit equals revenue minus cost. For zero revenue, return `margin_percent: null` and render it as “—”; never divide by zero.
- Historical payments, wallet transactions, calls, and ledger entries are not hard-deleted or silently rewritten. Corrections use explicit adjustment/reversal records.

### 5.7 Campaigns and fake dialer

- An organization user can create an outbound campaign by selecting an eligible agent and outbound number and uploading CSV or Excel contacts.
- Required contact data: E.164 phone number; name and context are optional; other columns are retained as custom data.
- Validate file type, required columns, row-level phone format, duplicate numbers, and configured maximum list size. Return row-level accepted/rejected reasons and do not silently discard errors.
- Store uploads on a private disk with generated filenames; validate actual file content/size as well as extension, then delete the source file after parsing succeeds or fails. Retain only source filename, import summary, and persisted contacts.
- Contacts use the required statuses: pending, dialing, in progress, ended, declined, unanswered, failed, and cancelled. Attempts and total duration are visible.
- Persist `in_progress` for the display label “In progress”; keep the other assignment status names consistent across database, API, and UI.
- Laravel queued jobs simulate answer/end, decline, failure, or no answer outcomes. No real calls are placed.
- Campaign states: draft, queued, running, paused, stopped, completed, failed. Start, pause, resume, and stop actions must follow allowed transitions.
- Show persisted progress counts and refresh active campaign detail at least every 5 seconds. Polling is sufficient; push updates are out of scope.
- Enforce one active campaign per agent and prevent the same destination number appearing in another active campaign of the same organization.
- Treat `queued`, `running`, and `paused` campaigns as active for agent locks and phone-number reservations.
- Enforce each organization’s maximum concurrent calls through database-backed slots/locks, not an unlocked count query.
- Pause prevents new contact jobs from dialing while preserving locks/reservations required for safe resume. Stop prevents new dials, cancels pending work, releases reservations/agent lock, and allows in-flight work to settle consistently.
- Retries obey configured maximum attempts and delay. Each attempt is uniquely recorded so a retried job cannot duplicate an attempt.
- Export a campaign’s contacts and outcomes to CSV or Excel.
- Escape spreadsheet formula-leading values in CSV exports and restrict exported contact/phone data to authorized users.

#### Campaign state transitions

| Current state | Action/event | Next state | Rules |
|---|---|---|---|
| draft | Start | queued | Validate contacts, agent, outbound number, agent lock, and number reservations atomically. |
| queued | Worker begins | running | Only after eligible work is available and the campaign is not paused/stopped. |
| running | Pause | paused | Stop claiming new contacts; preserve agent lock and number reservations. In-flight call may finish. |
| paused | Resume | running | Reuse existing lock/reservations; enqueue eligible pending work. |
| queued/running/paused | Stop | stopped | Prevent new dials; cancel pending contacts; settle in-flight calls; release locks/reservations after no call remains in flight. |
| running | All contacts terminal | completed | Release locks/reservations after any in-flight calls settle. |
| queued/running | Unrecoverable processing failure | failed | Mark remaining pending contacts failed with a reason; release resources only after in-flight work is reconciled. |

Repeated requests for the current state should be idempotent where safe. Invalid transitions return HTTP 409 with the current state and allowed actions. A stopped or completed campaign cannot resume; create a new campaign instead.

#### Demo call and credit policy

Use a simple deterministic billing policy so wallet and finance behavior can be tested without a real telephony rate card:

- Every dial attempt creates one `calls` record and exactly one `call_ledger_entries` record, including failed, declined, and unanswered attempts.
- An answered call ending with status `ended` is billable at a configurable flat integer credit amount and revenue amount per answered call. This avoids estimating a billable duration before the fake dialer returns an outcome.
- Declined, unanswered, and failed attempts charge zero credits and zero customer revenue. They may have a configured fake operational cost; the default is zero so the demo remains reproducible.
- Revenue for a billable attempt is the configured integer minor-unit revenue per answered call. Cost is computed from a configurable integer minor-unit cost-per-started-minute, rounding duration up to a minute; the demo may produce either profit or loss. Persist calculation inputs/rates with the call/ledger so later configuration changes do not rewrite history.
- After an answered outcome, lock the wallet and check available credits before committing the billable result. If no credit remains, mark the call as failed with an insufficient-credit reason, charge zero, create a zero-revenue ledger row, and pause the campaign. Never create a negative balance.
- The call, ledger entry, and any wallet debit/transaction are committed atomically and idempotently by call ID.
- Tests inject fixed dialer outcomes and fake rates. Demo seed data includes both profitable and loss-making examples.

## 6. Database Design and Integrity Requirements

Use relational tables, foreign keys, database transactions, and indexes for frequent filter paths. IDs should use the framework’s normal big integer conventions. Store money as integer minor units (paise/cents), not floating point. Use JSON only for flexible settings or custom import columns; frequently filtered values remain typed columns.

### 6.1 Framework and identity tables

| Table | Purpose and key requirements |
|---|---|
| `users` | Staff and organization identities; unique email, hashed password, account type/status, timestamps. Add 2FA fields only if bonus is implemented. |
| `password_reset_tokens` | Laravel password reset support if enabled. |
| `sessions` | Session storage if database session driver is used. |
| `cache`, `cache_locks` | Framework cache and lock storage when database drivers are selected. |
| `jobs`, `job_batches`, `failed_jobs` | Database queue processing, batches, and failed-job inspection. |
| `personal_access_tokens` | Sanctum token records if token-based auth is used. |
| `roles`, `permissions`, `model_has_roles`, `model_has_permissions`, `role_has_permissions` | Spatie RBAC schema; seed the three staff roles and organization roles/permissions needed for the workflows. |
| `organization_users` | Unique organization/user membership, membership role/status, invitation/join metadata. |
| `organization_invitations` | Organization, normalized email, hashed single-use token, invited-by user, role, expiry, accepted/revoked timestamps. Revoke/reissue invalidates previous tokens. |

Framework migrations should be generated using Laravel/package migrations, not hand-copied schemas. Only create tables for drivers/features actually selected.

### 6.2 Business tables

| Table | Key fields and rules |
|---|---|
| `organizations` | Unique code and slug; name/contact details; active/inactive/suspended status; SMS, transfer, and caller-memory booleans; max concurrent calls; creator; soft delete. Index `(status, created_at)` and frequently combined feature filters. |
| `organization_phone_numbers` | Organization FK, unique `(organization_id, phone_e164)`, E.164 number, label, inbound/outbound/both direction, status, default flag, verification timestamp. |
| `agents` | Organization FK, unique code, name, optional assigned phone, voice provider/ID/name, languages JSON, inbound/outbound/both direction, SIP/web type, draft/active/inactive status, transfer and memory settings, creator, soft delete. Index `(organization_id, status)`, `(organization_id, call_direction)`, `(organization_id, call_type)`. |
| `packages` | Unique code; name/description; `price_minor`, ISO currency, credits, optional validity, active/inactive status, featured/order fields, soft delete. |
| `payment_gateway_settings` | Provider/environment, encrypted secret and webhook secrets, publishable key, safe key suffix, active flag, creator and rotation metadata. Never serialize encrypted fields. |
| `payments` | Organization/package FKs; checkout/payment provider IDs; package name/amount/currency/credits snapshots; pending/paid/failed/refunded status; paid/expiry timestamps and safe metadata. Unique provider identifiers where present; index organization/status/date. |
| `webhook_events` | Provider, unique `(provider, event_id)`, event type, related payment, processing status, attempts, timestamps, and bounded/sanitized payload or payload reference. |
| `wallets` | Unique organization FK; current credits and lifetime purchased/used counters. |
| `wallet_transactions` | Wallet and organization FKs; optional payment/call FKs; credit/debit/refund/adjustment type; signed delta; before/after balances; unique idempotency key; creator and timestamp. Unique payment and call references when non-null. |
| `calls` | Organization/agent FKs; optional campaign/contact FKs; attempt number; direction/type; from/to numbers; queued/dialing/in-progress/ended/declined/unanswered/failed/cancelled status; duration and lifecycle timestamps; provider metadata; rate snapshot fields needed by the demo billing policy. Unique `(campaign_contact_id, attempt_number)` for campaign attempts. |
| `call_ledger_entries` | Unique call FK; organization/agent FKs; currency; revenue/cost minor units; signed profit minor units; credits charged; rate/calculation snapshot or auditable metadata. Index organization/date and agent/date. Treat as immutable. |
| `campaigns` | Organization/agent/optional outbound number/creator FKs; name/description; state; outbound number snapshot; source file metadata; contact count; attempt/retry policy; scheduled/started/paused/stopped/completed timestamps; import summary; soft delete. Index organization/status/date and agent/status. |
| `campaign_contacts` | Campaign and organization FKs; E.164 phone, optional name/context, custom-data JSON; status; attempts; total duration; last attempt/completion/failure fields. Unique `(campaign_id, phone_e164)`; index campaign/status and organization/phone. |
| `agent_campaign_locks` | Agent primary key, unique campaign, organization, lock time. Retain through pause; release on terminal state. |
| `active_campaign_numbers` | Organization, campaign, contact, E.164 number, reservation time. Unique `(organization_id, phone_e164)`; retain while active/paused and release on terminal campaign state. |
| `organization_call_slots` | Organization/slot number, optional unique active call, acquisition/lease expiry. Unique `(organization_id, slot_number)`; expired slots are recoverable. |
| `audit_logs` | Optional/bonus activity log: user, action, polymorphic target, old/new values, IP/user agent, timestamp. Index actor/date, target, and action/date. |
| `notifications` | Add only if database notifications are used for the selected workflow or bonus. |

### 6.3 Database invariants

- One wallet per organization.
- One wallet credit per payment and one debit per call.
- One event record per gateway provider/event ID.
- One ledger row per call; profit must equal revenue minus cost.
- Every terminal attempt has a ledger row; billable wallet debit and ledger effects are atomic and idempotent by call ID.
- Wallet balances cannot become negative. If credits are insufficient after an answered fake outcome, record a failed non-billable call and pause the campaign before another call starts.
- One contact per campaign/phone; one active reservation per organization/phone.
- One active campaign lock per agent.
- Organization membership is unique per organization/user.
- Every wallet balance change and corresponding wallet transaction commit or roll back together under a wallet row lock.
- Financial records are retained. Reversals/adjustments are additive records.
- Campaign state changes, locks, reservations, and call-slot acquisition/release use transactions and row-level locking where supported.
- Use composite indexes aligned to actual filters; eager-load relationships to avoid N+1 queries.

### 6.4 Index checklist

- `organizations`: `(status, created_at)`, `created_at`, and a composite index for feature flags filtered together.
- `organization_users`: unique `(organization_id, user_id)` and lookup indexes for `user_id` and membership status.
- `organization_invitations`: unique token hash and lookup indexes for organization/email and expiry/revocation status.
- `agents`: `(organization_id, status)`, `(organization_id, call_direction)`, `(organization_id, call_type)`.
- `payments`: `(organization_id, status)`, `(organization_id, created_at)`; unique checkout session/payment identifiers when present.
- `wallet_transactions`: `(organization_id, created_at)` plus unique payment/call/idempotency constraints.
- `calls`: `(organization_id, created_at)`, `(agent_id, created_at)`, `(campaign_id, status)`, `(status, created_at)`.
- `call_ledger_entries`: `(organization_id, created_at)`, `(agent_id, created_at)`, and unique `call_id`.
- `campaigns`: `(organization_id, status)`, `(agent_id, status)`, `(organization_id, created_at)`, and `scheduled_at`.
- `campaign_contacts`: `(campaign_id, status)`, `(organization_id, phone_e164)`, and unique `(campaign_id, phone_e164)`.
- `audit_logs`: `(user_id, created_at)`, `(auditable_type, auditable_id)`, `(action, created_at)` if enabled.

Add indexes based on final SQL filters and inspect query plans for the 20,000-row finance/call workload; avoid redundant indexes without evidence.

### 6.5 Migration and database compatibility

- Order migrations by dependency: identity/RBAC, organizations/memberships, phone numbers/agents, packages/gateway/payments, wallets, calls/ledger, campaigns/contacts, locks/reservations/slots, then audit/notifications.
- Use framework/package migration generators for Laravel, Sanctum, Spatie, queue, cache, and notification tables.
- MySQL 8 is the acceptance database because campaign execution depends on transactional row locks and uniqueness across concurrent workers. SQLite may be used for fast non-concurrency tests, but it does not prove lock correctness.
- Run dedicated MySQL concurrency tests for simultaneous webhook delivery, campaign starts, phone reservations, and call-slot acquisition.
- Keep migrations compatible with the selected database and seeders repeatable from an empty database.

## 7. Backend API Requirements

### 7.1 API conventions

- Prefix all application API routes with `/api/v1`; exclude the signed Stripe webhook from user-session authentication while retaining signature verification and throttling.
- Return JSON for APIs, stable field names, validation errors keyed by field, and appropriate 401/403/404/409/422 responses.
- Paginated collections return data plus page/total metadata. Filtering and sorting happen in SQL, not after loading all rows.
- Validate all writes with Form Requests; keep business operations in services/actions and asynchronous execution in jobs.
- Apply policy/permission checks and organization ownership checks before returning or mutating records.
- Do not return passwords, tokens, encrypted gateway secrets, private uploaded file paths, or unnecessary raw webhook payloads.
- Rate-limit login, import, export, checkout-session, and webhook endpoints. Do not log passwords, payment secrets, full webhook secrets, or uploaded contact contents.

### 7.2 Endpoint inventory

The following route inventory is the API contract baseline. Controllers and response wrapper implementation may vary, but routes, permissions, query behavior, and outcomes must be documented and consistent.

| Area | Required operations |
|---|---|
| Auth | `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me`; same login accepts staff or organization user and enforces account type/status. |
| Dashboard | `GET /api/v1/admin/dashboard/summary`, `GET /api/v1/admin/dashboard/finance-series?from=&to=`. |
| Organizations | `GET/POST /api/v1/admin/organizations`, `GET/PATCH/DELETE /api/v1/admin/organizations/{id}`, `POST .../{id}/activate`, `POST .../{id}/deactivate`, `POST /api/v1/admin/organizations/bulk-actions`, `GET /api/v1/admin/organizations/export`, `GET /api/v1/admin/organizations/{id}/summary`. |
| Organization access | Staff `GET/POST /api/v1/admin/organizations/{id}/users`, `DELETE /api/v1/admin/organizations/{id}/users/{userId}`; invitation acceptance `POST /api/v1/auth/invitations/accept`. Staff can reissue or revoke pending invitations. |
| Agents | `GET/POST /api/v1/admin/agents`, `GET/PATCH/DELETE /api/v1/admin/agents/{id}`; list filters include organization, status, direction, and call type. |
| Organization agents | `GET /api/v1/organization/agents` returns eligible agents for campaign selection, scoped to the authenticated organization. Agent creation and editing remain staff-managed. |
| Packages | Staff `GET/POST /api/v1/admin/packages`, `GET/PATCH/DELETE /api/v1/admin/packages/{id}`; organization `GET /api/v1/organization/packages`. |
| Payments | `POST /api/v1/organization/checkout-sessions`, `GET /api/v1/organization/payments`, `GET /api/v1/organization/payments/{id}`, staff `GET /api/v1/admin/payments`, `GET /api/v1/admin/payments/export`, Super Admin `GET/PATCH /api/v1/admin/payment-gateway`, and `POST /api/v1/webhooks/stripe`. |
| Wallet | `GET /api/v1/organization/wallet`, `GET /api/v1/organization/wallet/transactions`; no general endpoint directly sets a balance. |
| Finance | `GET /api/v1/admin/finance/calls`, `GET /api/v1/admin/finance/organizations`, `GET /api/v1/admin/finance/export`; filters apply consistently to rows and totals. |
| Campaigns | Organization `GET/POST /api/v1/organization/campaigns`, `GET /api/v1/organization/campaigns/{id}`, `POST /api/v1/organization/campaigns/{id}/contacts/import`, `POST .../{id}/start`, `POST .../{id}/pause`, `POST .../{id}/resume`, `POST .../{id}/stop`, `GET .../{id}/progress`, `GET .../{id}/contacts`, and `GET .../{id}/report`. Staff list/detail/control equivalents are under `/api/v1/admin/campaigns` with cross-organization permissions. |

#### List and mutation contract details

- List endpoints accept `page`, `per_page` (default 25, maximum 100), documented sort fields/direction, and module-specific filters. Invalid filters return 422; unsupported sort fields are rejected rather than interpolated into SQL.
- Organization list filters: `search`, `status`, `created_from`, `created_to`, `sms_enabled`, `call_transfer_enabled`, and `caller_memory_enabled`.
- Agent filters: `organization_id`, `status`, `call_direction`, `call_type`, and search.
- Finance filters: organization, agent, call status, date range, and `result=profit|loss|all`. Date boundaries use ISO 8601 and are interpreted in the configured application timezone; stored timestamps are UTC.
- Campaign history filters: status, agent, date range, and search. Progress endpoint returns total contacts and counts by contact status.
- Campaign creation/import is available to Organization Owner/Admin; Organization Member can view campaigns but cannot create or control them.
- Organization campaign routes derive organization scope from the authenticated membership; clients cannot submit an alternate organization ID to broaden access.
- CSV exports use active filters and permissions, stream or queue large files, escape formula-leading cells, and exclude secrets/private storage paths.
- Imports enforce configurable maximum upload bytes and row count, store files privately under generated names, and return a stable import summary without exposing local paths.
- Bulk organization actions return a per-ID result so one invalid row does not conceal successful/failed rows. A bulk request may not bypass the same validation as a single-item request.
- Deleting an organization/agent/package with dependent history uses soft deletion or a 409 conflict; financial history is never cascaded away.

### 7.3 Payment processing flow

1. Authenticated organization owner/admin selects an active package.
2. API creates a pending payment using package snapshots, then creates Stripe Checkout in test mode. Repeated checkout requests use an idempotency key or return the existing active pending session for the same request.
3. Stripe sends a webhook; API verifies its signature before trusting the body.
4. Persist/claim the unique event ID and process supported success events transactionally.
5. Confirm checkout session, payment intent, amount, currency, organization, and package snapshot match the local pending payment. A mismatch is quarantined and cannot credit the wallet.
6. Lock the payment and wallet; if already applied, return idempotently.
7. Insert the unique wallet transaction, update wallet counters/balance, mark payment paid and event processed, then commit.
8. On processing errors, preserve retry observability without partial credits. Refunds are recorded as payment/refund events; automated wallet clawback is outside required scope and must not create a negative balance or erase original history.

### 7.4 Campaign import and execution flow

1. Validate campaign ownership, eligible active outbound agent, outbound number, available credits, and uploaded file constraints.
2. Parse rows; normalize/validate E.164 phones; deduplicate within file; persist valid contacts and an import summary for rejected rows.
3. Enforce configured list cap before accepting the campaign.
4. On start, require at least one available credit, then lock campaign/agent and reserve destination numbers in a transaction; reject conflicts with a useful response.
5. Dispatch work to the queue. Each job reloads campaign/contact state, acquires an organization call slot atomically, records an attempt, simulates a result, and writes call/ledger/wallet effects under the demo billing policy before releasing the slot.
6. Jobs check campaign state before dialing and before scheduling retries. Retry only `unanswered` and `failed` attempts that are not caused by insufficient credits; declined attempts are terminal. Pause/stop operations therefore affect pending jobs.
7. Release agent and number reservations only when the campaign reaches a terminal state. Recover expired call-slot leases.

### 7.5 Import/export edge cases

- Reject empty files, missing/duplicate headers, unsupported encodings, malformed rows, files above the configured byte limit, and row counts above the cap with actionable errors.
- Standard headers are `phone`, `name`, and `context`; phone header matching is case-insensitive after trimming. Preserve non-standard columns as string-valued custom data.
- Strip whitespace and normalize valid international numbers to E.164. Do not guess a country code for ambiguous local numbers; reject them with a row error.
- For duplicate numbers in one upload, keep the first valid row and report later rows as duplicates. If a phone is already reserved by another active campaign in that organization, reject campaign activation with the conflicting phone count; do not silently drop contacts.
- Excel formulas are not evaluated. Imported cell values are treated as plain text.
- Exports use a stable documented column order, ISO 8601 timestamps, explicit currency codes, and UTF-8. Formula-leading text is escaped to prevent spreadsheet formula injection.

## 8. React Application Requirements

### 8.1 Technical direction

- Integrate React and TypeScript into the existing Laravel/Vite app.
- Use a typed API client, shared response types, and route guards for user experience.
- Keep authorization decisions on the backend; frontend permission checks only control presentation.
- Support responsive layouts and accessible labels, keyboard operation, focus handling, and validation feedback.
- Use Sanctum cookie-based same-origin authentication and CSRF handling; keep secrets and bearer tokens out of local storage.

### 8.2 Staff screens

1. **Login:** authentication, invalid credentials, inactive user, session/token expiry.
2. **Dashboard:** six core KPIs, monthly revenue/cost chart, loading/empty/error states.
3. **Organizations:** server-paginated table, search, all specified filters, create/edit, activation, soft-delete confirmation, bulk actions, CSV download, detail tabs for agents and role-appropriate wallet/transactions; Super Admin can invite/revoke organization users.
4. **Agents:** server-paginated table and filters; create/edit form for organization, voice, language, direction, type, phone, transfer settings, and status.
5. **Packages and payments:** package CRUD/status and purchase history; avoid showing full gateway secrets.
6. **Finance:** ledger, date and entity filters, organization totals/margin, profit/loss filtering, CSV download.
7. **Campaign oversight:** campaign history, filters, progress/contact statuses, permitted controls, and report download.

### 8.3 Organization screens

1. **Organization home:** wallet balance and recent activity.
2. **Packages/checkout:** active package selection, redirect to test checkout, pending/success/failure result states, and purchase history.
3. **Campaign creation:** agent/number selection, CSV/Excel upload, import validation summary, and create/start flow.
4. **Campaign list/detail:** progress, status counts, contact outcomes, permitted pause/resume/stop controls, and report download.
5. **Organization agents:** show eligible organization agents for campaign selection; agent creation and editing remain staff-managed.
6. **Invitation acceptance:** validate the single-use invite, collect a new password, and show expired/revoked/already-used states.

### 8.4 Shared UI behaviors

- Every data table has loading, empty, error, and pagination states.
- Filters are reflected in requests and retained while paging; reset clears them.
- Mutations show success/failure feedback and disable repeat submission while pending.
- Destructive actions require confirmation and explain impact.
- Campaign actions reflect legal state transitions; unavailable actions are disabled and backend conflicts are rendered clearly.
- Upload UI shows accepted/rejected row counts and actionable row errors.
- Tables do not fetch unbounded data; large exports are generated server-side.

## 9. Testing and Acceptance Plan

### 9.1 Required automated feature tests

1. Super Admin can access allowed administration routes.
2. Finance can access permitted finance/payment routes but cannot perform forbidden support/admin mutations.
3. Support is denied finance-only routes even when calling APIs directly.
4. Unauthenticated users receive 401; authenticated users without permissions receive 403.
5. Organization users cannot read or mutate another organization’s resources by changing IDs.
6. Duplicate Stripe event delivery creates one paid payment credit and one wallet transaction only.
7. Invalid webhook signature and unsupported/failed events do not credit the wallet.
8. Wallet transaction and balance remain consistent when processing fails or is retried.
9. Finance totals equal the sum of matching ledger rows; loss/profit and zero-revenue cases are handled.
10. Campaign import rejects invalid numbers, deduplicates contacts, handles custom columns, reports bad rows, and enforces maximum list size.
11. Empty files, bad headers/encoding, over-size uploads, formulas, and ambiguous local phone numbers receive safe, deterministic handling.
12. Campaign pause prevents queued contacts from starting; resume restarts eligible pending contacts; stop cancels pending work and releases reservations safely.
13. Concurrent starts cannot claim one agent twice or reserve the same organization number twice.
14. Organization concurrency slots never exceed the configured limit and expired leases can be recovered.
15. Exports apply the same filters and permissions as list endpoints and escape formula-leading values.
16. Invitation tokens are hashed, single-use, expire after 72 hours, and fail after revocation; organization detail responses do not expose wallet/payment details to Support.
17. A mismatched webhook amount/currency/session never credits a wallet; an insufficient-credit answered fake outcome creates no debit and pauses the campaign.
18. Retries occur only for failed/unanswered attempts within the configured maximum; declined and insufficient-credit attempts are terminal.

### 9.2 Manual reviewer walkthrough

1. Log in as Super Admin and inspect dashboard, organizations, agents, packages, and campaign oversight.
2. Log in as Finance and verify finance/payment access while a forbidden route is denied.
3. Log in as Support and verify operational access while finance endpoints are denied.
4. Log in as an organization user, view packages, begin Stripe test checkout, and inspect wallet/payment history after webhook success.
5. Upload a mixed-validity contact file, inspect validation results, run a campaign, pause/resume/stop it, then download its report.
6. Inspect finance ledger totals and demonstrate both profit and loss rows.
7. Run required tests and show seeded data counts/performance behavior.

### 9.3 Performance and quality checks

- Use pagination for all large tables and SQL aggregates for dashboard/report totals.
- Use eager loading and query inspection to prevent N+1 behavior.
- Test list/report paths with the required seed scale.
- Ensure migrations and seeders run from an empty supported database.
- Ensure generated demo data is deterministic enough for repeatable tests; avoid flaky tests that depend on uncontrolled random fake-dialer results.

## 10. Documentation and Submission Tasks

1. Keep `.env.example` limited to variable names and safe placeholders; commit no real keys/passwords.
2. Document required PHP, Composer, Node, database, and queue prerequisites.
3. Provide a setup path in fewer than ten commands, including install, environment setup, key generation, migration/seed, and frontend build/start.
4. Document queue worker startup and Stripe CLI/test webhook setup or equivalent reproducible test procedure.
5. List demo login credentials for Super Admin, Finance, Support, and organization access.
6. Add a “Decisions” section explaining fake dialer, database queue, integer currency, immutable ledger, database locks, and skipped bonus work.
7. Add API and architecture notes sufficient for a reviewer to explain the main data flow.
8. Commit work incrementally with descriptive messages as modules are completed: foundation; schema/RBAC; organizations/agents; packages/payments/wallet; calls/finance; campaigns/queue; API tests; React screens; documentation.
9. Record a five-minute walkthrough covering roles, core workflows, payment idempotency, finance, and campaign controls.
10. Verify repository visibility/access and submission artifacts before the deadline.

## 11. Development Plan: Small Tasks and Completion Gates

Implementation follows the required order. A phase gate must pass before the next phase is treated as complete; work may be split into small commits.

The repository currently contains a Laravel 13/PHP 8.4 skeleton. Its `package.json` has Laravel/Vite/Tailwind tooling but no React or TypeScript dependencies; adding and configuring those belongs to Phase 4. The current welcome page is not an existing admin UI.

### Phase 0 — Foundation and project decisions

- [ ] Confirm Laravel 13/PHP 8.4 baseline and chosen MySQL version.
- [ ] Confirm React + TypeScript through Laravel Vite as the frontend approach; defer dependency installation and UI work until Phase 4.
- [ ] Configure Sanctum and Spatie permission approach.
- [ ] Define encrypted database gateway settings and local Stripe webhook testing; never commit actual test credentials.
- [ ] Select database queue and local worker command.
- [ ] Write the role/permission matrix and organization data-boundary rules.
- [ ] Set defaults: 5,000 contacts per campaign, 10 MiB maximum import, 3 attempts, 60-second retry delay, and 3 concurrent calls per organization.
- [ ] Set demo billing defaults: 1 credit and ₹10.00 revenue per answered call, ₹2.50 operational cost per started minute, and fake call duration up to 10 minutes. Keep rates configurable and snapshot them on each ledger entry.
- [ ] Record setup prerequisites and the initial commit plan.

**Gate:** Project stack, environment assumptions, user types, and security boundaries are documented and reproducible.

### Phase 1 — Database schema, migrations, and seed data

#### Task group 1: Identity and framework infrastructure

- [ ] Review existing Laravel users/cache/jobs migrations and retain framework-generated structure where applicable.
- [ ] Add account type/status and required login metadata to users.
- [ ] Install/configure Sanctum tables and model support.
- [ ] Install/configure permission tables and seed permissions.
- [ ] Seed Super Admin, Finance, Support, Organization Owner/Admin, and Organization Member role definitions.
- [ ] Create organization membership migration with unique organization/user constraint.
- [ ] Add migration rollback coverage for the new identity schema.

#### Task group 2: Organizations and agents

- [ ] Create organizations migration with status, feature flags, contact fields, timezone/currency, concurrency limit, creator, and soft deletes.
- [ ] Add organization code/slug unique indexes and list/filter composite indexes.
- [ ] Create organization phone number migration with E.164 value and unique organization/phone pair.
- [ ] Create agents migration with voice, language JSON, phone, call direction/type, status, transfer configuration, memory flag, and soft delete.
- [ ] Add agent organization/status/direction/type indexes.
- [ ] Define foreign-key delete behavior so historical calls are not cascaded away.
- [ ] Create Eloquent relationships for organizations, memberships, phone numbers, and agents.

#### Task group 3: Packages, payment, and gateway settings

- [ ] Create package migration with price minor units, currency, credits, status, optional validity, and soft deletion.
- [ ] Create encrypted gateway settings storage and restrict model serialization.
- [ ] Create payment migration with immutable package snapshots and provider identifiers.
- [ ] Add unique provider identifiers and organization/status/date indexes.
- [ ] Create webhook event migration with unique provider/event ID and retry status fields.
- [ ] Define migration dependencies and rollback ordering for payment tables.

#### Task group 4: Wallet, calls, and finance

- [ ] Create one-wallet-per-organization migration.
- [ ] Create wallet transaction migration with signed credit delta, before/after balances, idempotency key, and nullable payment/call references.
- [ ] Add unique payment and call references to prevent double credit/debit.
- [ ] Create calls migration with attempt number, lifecycle timestamps, statuses, and optional campaign references.
- [ ] Create call ledger migration with unique call, revenue/cost/profit minor units, currency, and credits charged.
- [ ] Add organization/date, agent/date, and campaign/status indexes for reporting.
- [ ] Document record immutability and adjustment/reversal approach.

#### Task group 5: Campaign and concurrency tables

- [ ] Create campaigns migration with ownership, agent, outbound number snapshot, import metadata, state, attempts, retries, and lifecycle timestamps.
- [ ] Create campaign contacts migration with E.164 number, standard fields, custom JSON data, status and attempt counters.
- [ ] Enforce unique campaign/phone and index campaign/status and organization/phone.
- [ ] Create agent campaign lock table with agent primary key and unique campaign.
- [ ] Create active campaign number reservations with organization/phone unique constraint.
- [ ] Create organization call slots with unique organization/slot and unique active-call reference.
- [ ] Add audit log migration; add database notifications only if used.
- [ ] Document state transitions, transaction boundaries, lease expiry, and recovery behavior.

#### Task group 6: Models, factories, and seed data

- [ ] Add Eloquent models, casts, relationships, and factories for each business table.
- [ ] Build role/permission seeder and documented test users.
- [ ] Seed 50 organizations with varied status and feature flags.
- [ ] Seed 200 agents across organizations with varied call direction/type/status.
- [ ] Seed packages, payments, wallets, and wallet transaction history.
- [ ] Seed 20,000 calls and 20,000 matching finance ledger entries with positive and negative profit cases.
- [ ] Seed several campaigns with contacts and varied states/outcomes.
- [ ] Target recommended demo volumes: 5 packages, 100 payments, 1,000+ wallet transactions, 5–10 campaigns, and 500–1,000 campaign contacts.
- [ ] Make seed command repeatable and document expected run time/requirements.
- [ ] Seed test-only staff and organization credentials with a shared documented development password; never use these as production defaults.
- [ ] Verify constraints and indexes against representative list/report query patterns.
- [ ] Verify call, ledger, and wallet transaction counts and arithmetic invariants after seeding.

**Gate:** Empty database migration and seeding succeeds; all required counts and data relationships are verified.

### Phase 2 — Laravel backend services and API

#### Task group 1: API and authentication foundation

- [ ] Define versioned API prefix and standard JSON response/error behavior.
- [ ] Implement staff login/logout/current-user endpoints.
- [ ] Implement one account-aware login/logout/current-user flow that distinguishes staff from organization membership and strictly checks account status.
- [ ] Implement staff invitation create/reissue/revoke and organization invitation acceptance; do not enable public self-registration.
- [ ] Make invitation tokens single-use, hashed at rest, revocable, and valid for 72 hours.
- [ ] Add middleware and policies for roles, permissions, account status, and organization scoping.
- [ ] Add tests for 401, 403, inactive accounts, and cross-organization access denial.

#### Task group 2: Dashboard and organization APIs

- [ ] Implement dashboard KPI aggregate service.
- [ ] Implement monthly revenue-versus-cost aggregate endpoint.
- [ ] Implement organization server-side pagination, search, status/date/feature filters.
- [ ] Implement organization create/show/update and validation.
- [ ] Implement activate/deactivate and soft-delete actions.
- [ ] Implement bulk actions with per-record result reporting.
- [ ] Implement filtered CSV export.
- [ ] Implement detail response with agents, wallet balance, and transaction page.
- [ ] Add permission, filter, pagination, and export tests.

#### Task group 3: Agent and package APIs

- [ ] Implement agent list/filter endpoint and eager-loaded organization summary.
- [ ] Implement agent create/update/status actions and validation.
- [ ] Reject agent changes that conflict with active campaign rules.
- [ ] Implement package CRUD/status endpoints.
- [ ] Implement package history endpoint with snapshots.
- [ ] Add role and validation tests for all mutations.

#### Task group 4: Checkout, webhook, and wallet services

- [ ] Configure Stripe test SDK/client from the encrypted active gateway setting.
- [ ] Implement organization package list and checkout-session endpoint.
- [ ] Persist pending payment and package snapshots before redirecting.
- [ ] Implement webhook signature verification and event-type filtering.
- [ ] Implement event claim/idempotency using unique database constraint.
- [ ] Lock payment/wallet and perform payment update, wallet transaction, balance update, and webhook completion atomically.
- [ ] Implement safe duplicate handling and retry/error logging.
- [ ] Implement wallet summary and paginated transaction history.
- [ ] Ensure gateway-setting API never returns secret values.
- [ ] Add tests for valid, duplicate, invalid-signature, failed, and unsupported events.
- [ ] Add a MySQL-backed concurrent-delivery test proving simultaneous copies create one wallet credit.

#### Task group 5: Finance APIs

- [ ] Implement paginated per-call ledger query with organization/agent/status/date filters.
- [ ] Implement organization financial totals from ledger aggregates.
- [ ] Implement margin calculation and zero-revenue behavior.
- [ ] Implement profit-only and loss-only filtering.
- [ ] Implement CSV export with exactly matching filters and permission checks.
- [ ] Add fixture-based arithmetic and export tests.

#### Task group 6: Campaign import and execution

- [ ] Implement campaign draft creation and ownership/agent/number validation.
- [ ] Validate file type, encoding, headings, required phone column, and maximum row count.
- [ ] Normalize and validate E.164 numbers; report invalid rows and remove duplicates deterministically.
- [ ] Persist accepted contacts with optional standard fields and custom columns JSON.
- [ ] Implement transactional start with campaign lock, agent lock, and destination reservations.
- [ ] Reject start when wallet has no available credit; lock/recheck wallet for every answered billable outcome.
- [ ] Implement queued contact job and database-backed organization call-slot acquisition.
- [ ] Implement fake dialer outcomes, durations, attempt record, contact status updates, and retry scheduling.
- [ ] Ensure every job checks campaign state before dialing and retrying.
- [ ] Implement pause, resume, stop, completion, and failure transitions with correct lock release/retention.
- [ ] Implement expired lease recovery and worker-failure handling.
- [ ] Implement progress endpoint, campaign history filters, contact detail, and CSV/Excel report.
- [ ] Add tests for import, duplicates, max size, state transitions, pause/stop, agent conflict, number conflict, concurrency, and retry idempotency.
- [ ] Verify stop with an in-flight call retains resources until reconciliation, then releases them exactly once.

#### Task group 7: Backend quality and security

- [ ] Audit protected routes for missing policy/permission checks.
- [ ] Verify organization scoping on nested resources and exports.
- [ ] Verify no secrets or raw sensitive payloads leak in resource serialization/logging.
- [ ] Inspect query count for table and dashboard endpoints; remove N+1 behavior.
- [ ] Confirm large listings are paginated and reports aggregate in SQL.
- [ ] Run feature tests and fix failures before frontend integration.
- [ ] Run lock/concurrency acceptance tests against MySQL 8; do not infer correctness from SQLite results.

**Gate:** Required API workflows and feature tests pass, including payment idempotency and campaign execution controls.

### Phase 3 — Documentation and reviewer setup

- [ ] Document PHP/Composer/Node/database prerequisites.
- [ ] Write setup sequence of fewer than ten commands.
- [ ] Document environment configuration and safe Stripe test credentials/webhook setup.
- [ ] Document migrate/seed commands and expected demo account credentials.
- [ ] Document queue worker startup and how to see failed jobs.
- [ ] Add architecture overview and key data-flow explanations.
- [ ] Add “Decisions” section for fake dialer, queue driver, integer money, immutable ledger, idempotency, and concurrency locks.
- [ ] Confirm `.env.example` contains placeholders only and no actual secrets.
- [ ] Outline the five-minute walkthrough and submission checks.
- [ ] Keep documentation accurate against implemented endpoint names and commands.

**Gate:** A reviewer following README can install, seed, authenticate, run workers, and reproduce the main workflows.

### Phase 4 — React UI

#### Task group 1: Application foundation

- [ ] Add React/TypeScript packages and Vite entry point to Laravel integration.
- [ ] Configure frontend routes, typed API client, auth state, and permission helpers.
- [ ] Build responsive admin/organization layout and navigation.
- [ ] Build reusable form, table, filter, pagination, status badge, confirmation, notification, and empty/loading/error components.
- [ ] Verify unauthorized API responses are handled without exposing protected screens/data.

#### Task group 2: Staff screens

- [ ] Build login and account/session states.
- [ ] Build dashboard cards and 12-month revenue/cost chart using the configured application timezone.
- [ ] Build organization list, filters, CRUD forms, bulk actions, CSV export, and detail page.
- [ ] Build agent list, filters, create/edit form, and active campaign conflict feedback.
- [ ] Build package management and purchase history screens.
- [ ] Build finance ledger, filters, organization totals, margin and profit/loss views, CSV export.
- [ ] Build campaign oversight/history/detail/progress and allowed control actions.
- [ ] Verify Finance and Support navigation reflects their distinct permissions.

#### Task group 3: Organization screens

- [ ] Build organization dashboard with wallet summary and recent transactions.
- [ ] Build package list and Stripe Checkout handoff/result states.
- [ ] Build payment history.
- [ ] Build campaign creation/upload and row-level import feedback.
- [ ] Build campaign list/detail, progress counts, contact table, pause/resume/stop controls, and report download.
- [ ] Build agent management only for organization roles allowed by policy.
- [ ] Verify organization users cannot navigate or request another organization’s data.

#### Task group 4: UI acceptance

- [ ] Test responsive layout and keyboard/accessibility basics.
- [ ] Verify filters remain applied through pagination and reset correctly.
- [ ] Verify loading, empty, error, success, and conflict states for every major workflow.
- [ ] Verify destructive actions have confirmation and pending buttons prevent duplicate submissions.
- [ ] Complete manual staff and organization walkthrough using seeded accounts.

**Gate:** Required scenarios are operable end to end through the UI, with API authorization independently verified.

### Phase 5 — Final acceptance and optional bonuses

- [ ] Run all required feature tests on a clean database.
- [ ] Verify 50 organizations, 200 agents, 20,000 calls and ledger rows, and varied profit/loss examples.
- [ ] Verify dashboard/report performance with seeded scale and confirm no N+1 regressions.
- [ ] Verify duplicate webhook test results and wallet ledger consistency.
- [ ] Verify campaign concurrency and pause/stop behavior with queued work.
- [ ] Review README, `.env.example`, incremental Git commits, repository access, and walkthrough recording.
- [ ] Only after required gates pass, consider audit UI, admin 2FA, and queued monthly finance email.

**Final gate:** All required assignment acceptance criteria are demonstrable and submission materials are ready before 3 December 2026.

## 12. Risks and Handling

| Risk | Required handling |
|---|---|
| Scope exceeds the deadline | Complete financial consistency, authorization, campaign execution, and required demo paths before bonus work; do not represent an incomplete required feature as complete. |
| Duplicate or concurrent webhooks | Unique event/payment constraints, wallet row locks, and a single transaction for credit effects. |
| Campaign races across queue workers | Database locks, unique reservations, slot rows/leases, and state rechecks inside jobs. |
| Large seeded dataset slows UI | Server-side pagination, indexed filters, SQL aggregates, and eager loading. |
| Uploaded contact file has bad rows | Row-level validation summary; accepted contacts are explicit; invalid rows are not silently called. |
| Test dialer randomness makes tests flaky | Inject/fake outcome selection in tests; assert state transitions with controlled outcomes. |
| Credentials leak in responses or Git | Environment/encrypted storage, safe resource serializers, `.env.example` placeholders, and repository secret review. |

## 13. Assumptions and Defaults

- `base.md` determines required scope. Where `resources.md` adds suggestions or contradicts the brief, the brief wins.
- Laravel 13 and PHP 8.4 are already present in the repository and satisfy the Laravel 11+ requirement.
- Use MySQL 8, Laravel-integrated React + TypeScript + Vite, Sanctum, Spatie permissions, Laravel database queues, Stripe test mode, and Laravel storage unless implementation discovery requires a documented compatible adjustment.
- Organization accounts are included because the brief says organizations buy packages and create campaigns; only the three named roles are staff roles.
- Use defaults of 5,000 contacts, 10 MiB import size, 3 attempts, 60-second retry delay, and 3 concurrent calls per organization; expose them through configuration and allow an organization concurrency setting.
- Use demo billing defaults of 1 credit and ₹10.00 revenue per answered call, with ₹2.50 cost per started minute and a fake duration maximum of 10 minutes. These allow profit and loss outcomes; persist the rate snapshot and use fixed values in tests.
- Use CSV/Excel import/export as requested; the selected library must support the chosen PHP/Laravel version and be documented.
- Bonus features are optional and must not block or replace required acceptance criteria.
- Only fake/demo data is used. No real calling integration is required.
