# Call Force AI: system guide

This guide explains how the application is put together, from its database to the Laravel API and the React screens. It is written for someone learning the codebase.

## 1. What the application does

Call Force AI is an operations console for a simulated AI calling platform. Staff manage customer organizations, agents, campaigns, packages, payments, finance reports, and audit history. Organization users manage their campaigns and wallet. Campaign calls are simulated by a fake dialer; the app does not place real calls or handle real customer data.

The main technologies are:

- **Laravel 13 / PHP** for web pages, API endpoints, database access, background jobs, validation, and business rules.
- **MySQL 8** as the intended database for concurrent behavior. SQLite is used for the quick automated test suite.
- **React 19 + TypeScript** for the interactive workspace screens.
- **Vite** to compile the React and CSS source files.
- **Laravel Sanctum** for same-origin browser sessions and CSRF protection.
- **A database queue** for background campaign work.
- **Stripe Checkout** behind a payment-provider interface. The repository is configured for test-mode use; the fake dialer is also intentional.

At a high level:

```text
Browser (React)
    │ same-origin HTTP + session cookie + CSRF token
    ▼
Laravel routes → middleware → controller → request validation
    │                                  │
    │                                  ├── model / Eloquent → database
    │                                  └── service → business rules / provider
    ▼
JSON API resources, CSV downloads, or queued jobs
```

## 2. Where to look in the repository

| Path | What it contains |
| --- | --- |
| `routes/web.php` | Routes that return the app shell for workspace URLs. |
| `routes/api.php` | Versioned API routes, grouped by staff, organization, and authentication. |
| `app/Http/Controllers/Api/V1/` | API request handling and response coordination. |
| `app/Http/Requests/Api/V1/` | Input validation and accepted request fields. |
| `app/Http/Resources/Api/V1/` | Shapes of API data returned to React. |
| `app/Models/` | Eloquent classes describing database records and relationships. |
| `app/Services/` | Multi-step business operations such as campaign execution and payment processing. |
| `app/Jobs/` | Work executed by Laravel's queue worker. |
| `app/Payments/` and `app/Contracts/` | Payment gateway interface, provider manager, and Stripe adapter. |
| `app/Http/Middleware/` | Account-active and staff-role checks. |
| `app/Observers/` | Automatic audit log recording for selected model changes. |
| `database/migrations/` | The database schema, created and evolved over time. |
| `database/seeders/` and `database/factories/` | Local demo data and test record builders. |
| `resources/views/app.blade.php` | HTML page that mounts the React app. |
| `resources/js/app.tsx` | Login, invitation acceptance, session restoration, and React startup. |
| `resources/js/workspace.tsx` | Main sidebar, role-based navigation, and page loading. |
| `resources/js/features/` | Feature-specific screens and their API wrappers. |
| `resources/js/workspace/` | Shared workspace pages, components, and campaign detail UI. |
| `resources/js/lib/` | Shared HTTP, authentication, and security helpers. |
| `resources/js/types/` | TypeScript definitions for API and business data. |
| `resources/js/shared/` | Shared components, query-string helpers, and small hooks/utilities. |

## 3. Database, explained by business area

Business tables use UUID primary keys. Most tables have timestamps. Organizations, users, agents, packages, and campaigns use soft deletes where appropriate, so deleting a record can preserve its history. Foreign keys, unique constraints, and indexes are important: they prevent invalid links and protect concurrency-sensitive operations.

### Users, organizations, and access

- **`users`** stores login identity, password hash, account type, status, and staff role. The password is automatically hashed. Two-factor secret data is encrypted, and secret fields are hidden from normal JSON serialization. Users can be staff or organization users.
- **`organizations`** stores each customer account, contact details, active status, currency, feature switches, and maximum concurrent call count.
- **`organization_users`** joins users to organizations and records the organization role (`admin` or `member`) and membership status. A unique organization/user pair prevents duplicate membership.
- **`organization_invitations`** stores the invited email and role, a hash of the invitation token, expiration, acceptance, and revocation times. The raw invitation token is not stored.
- **`organization_phone_numbers`** stores an organization's outbound numbers, their direction/status, whether one is the default, and verification time.

Relationship in plain terms: one organization can have many users, phone numbers, agents, campaigns, payments, and one wallet. A user may belong to more than one organization through `organization_users`.

### Agents and campaigns

- **`agents`** belongs to an organization. It stores the agent's name, voice configuration, supported languages, calling direction/type, status, and optional transfer settings. Voice fields are configuration data; they do not make this demo dial real calls.
- **`campaigns`** belongs to an organization, an agent, and the staff/user who created it. It records status and timestamps, the chosen outbound number (plus a number snapshot), import filename/summary, contact count, retry settings, and lifecycle timestamps.
- **`campaign_contacts`** is the accepted contact list for one campaign: phone, optional name/context/custom fields, status, attempt count, duration, and last failure. The campaign/phone unique key blocks duplicates within that campaign. Imported source files are deleted after parsing; accepted contact rows stay in the database.
- **`calls`** stores one simulated attempt, with organization, agent, optional campaign/contact, attempt number, call status, phone endpoints, duration, charged credits, financial rates, and start/end times. A unique contact/attempt pair prevents a duplicate attempt record.

Campaign contact and call statuses move through work states such as pending, dialing/in progress, and terminal outcomes such as ended, unanswered, declined, failed, or cancelled. Campaigns move through draft, queued/running, paused, stopped, completed, or failed states according to the operation.

### Campaign concurrency and recovery tables

These tables are implementation support that make concurrent workers safer:

- **`agent_campaign_locks`** reserves an agent for one active campaign.
- **`active_campaign_numbers`** reserves a contact phone number while it is being worked on, avoiding simultaneous campaigns to the same number in the same organization.
- **`organization_call_slots`** represents the organization's limited call capacity. A slot has a lease expiry so a crashed worker can be detected and recovered.

Unique constraints enforce these reservations even if two queue workers attempt the same action at once. `RecoverExpiredCampaignCallSlots` periodically reconciles stale leases.

### Packages, payments, and wallets

- **`packages`** describes purchasable credit bundles: name, price, currency, credit amount, optional validity, and status.
- **`payment_gateway_settings`** stores provider/environment and protected provider keys. Secret fields are encrypted at rest and hidden from API responses. A unique provider constraint means only one configuration row per provider.
- **`payments`** is the local record of a checkout attempt. It stores organization, package reference, a **snapshot** of package name/price/currency/credits, provider IDs, status, and timestamps. The snapshot preserves what was purchased even if a package is edited later. Idempotency key and provider IDs are unique when present.
- **`webhook_events`** records provider callback IDs and processing state. Provider/event is unique so replaying the same callback is recognized.
- **`wallets`** stores the current organization credit balance plus purchased/used totals. There is at most one wallet per organization.
- **`wallet_transactions`** is the append-only history of credits coming in or going out. It records the change, before/after balances, source payment/call/adjustment, actor, and unique idempotency key. It is the explanation for how the current balance was reached.

Money is represented in integer **minor units** (for example, paise for INR), not floating-point decimal numbers. This avoids rounding mistakes. UI formatting converts values for display.

### Finance and corrections

- **`call_ledger_entries`** stores the reporting values for a call: revenue, cost, profit, currency, and the rates used. Each call may have only one base ledger row. Finance reports use this table rather than recomputing history from current agent settings.
- **`financial_adjustments`** records corrections as new rows instead of rewriting old ledger rows. It can target a call ledger entry, wallet, payment, or another adjustment for reversal. It stores the reason, deltas, actor, idempotency key, and request hash. Wallet-changing adjustments also produce a linked wallet transaction.

This gives two kinds of financial history: a base call ledger and explicit correction rows. Reporting adds applicable ledger deltas when calculating adjusted revenue/cost/profit.

### Audit, Laravel support, and authentication tables

- **`audit_logs`** records who changed selected high-impact models, what action happened, old/new values, and request metadata (IP/user agent). Observers are registered for organizations, agents, packages, gateway settings, campaigns, financial adjustments, invitations, and memberships. It is not a record of every possible read or every model in the application.
- **`personal_access_tokens`** is Sanctum's token table, although the documented browser flow uses session cookies rather than putting bearer tokens in local storage.
- **`sessions`**, **`password_reset_tokens`**, **`cache`**, **`jobs`**, and **`failed_jobs`** are Laravel infrastructure tables for session state, password resets, cache, queued work, and failed queued work.
- User columns also include the TOTP secret, hashed recovery codes, and confirmation time for Super Admin two-factor authentication.

## 4. Backend request path and protections

A typical request works like this:

1. React calls a helper in `resources/js/lib/api.ts`.
2. Laravel matches a route under `/api/v1`.
3. Middleware checks the logged-in session, active account, and allowed staff role where required.
4. A Form Request validates submitted fields.
5. A controller checks the relevant organization/record scope and calls a service for multi-step work.
6. Eloquent/database transactions save related changes safely.
7. A Resource formats the result, or the controller streams a CSV file.

Routes are versioned below `/api/v1`. Public endpoints are limited to health, login, two-factor login verification, invitation acceptance, and signed payment webhooks. Authenticated session routes use Sanctum. API state-changing requests are protected by the browser's CSRF session setup. Login, invitation acceptance, checkout, imports, exports, and webhooks have rate limits where configured.

The React sidebar hides actions a role should not use, but that is only a convenience. Laravel route middleware and controller checks enforce permission on the server.

### Staff roles

- **Super Admin** has the broadest access: organizations, agents, packages, payments, finance, campaigns, gateway configuration, audit log, financial corrections, invitations, and two-factor setup.
- **Finance** can view dashboard/finance data, payments, adjustments, and packages. Finance is intentionally excluded from campaign management and sensitive configuration changes.
- **Support** can manage organizations, agents, and campaigns, and use the shared operations dashboard. Support cannot access finance reports or Super Admin settings.

### Organization roles

Organization accounts see only organizations they belong to. An **admin** can use the wallet and manage campaigns, and can purchase packages. A **member** has read-oriented access and does not see the wallet in the React navigation. Organization ownership and membership are checked by API code; changing a client-supplied organization ID does not grant access.

## 5. Backend feature map

| Feature | Main backend files | What it does |
| --- | --- | --- |
| Sign-in and account | `AuthController`, `TwoFactorController`, `EnsureActiveAccount`, `UserResource` | Starts/ends the session, returns the current user and organization memberships, checks active status, and optionally challenges Super Admins with TOTP. Recovery codes can be consumed once. |
| Organization administration | `OrganizationController`, `OrganizationUserController`, `OrganizationInvitationController` | Lists/searches organizations; creates and edits them; activates, deactivates, deletes, exports, and shows summaries; invites users, reissues/revokes invites, and removes memberships. It protects the last active organization administrator. |
| Agent management | `AgentController`, `OrganizationAgentController` | Staff create/update/list agents. Organization users can list agents in their organization for campaign setup. |
| Campaign management | `CampaignController`, `CampaignImportService`, `CampaignStartService`, `CampaignExecutionService` | Creates campaigns, imports CSV/XLSX contacts, starts/pauses/resumes/stops work, reports progress, paginates contacts, and streams a report. Access is organization-scoped or staff-role-scoped. |
| Background call processing | `ProcessCampaignContact`, `FakeDialer`, `RecoverExpiredCampaignCallSlots` | Queue jobs claim a contact, acquire an allowed call slot, simulate an outcome, charge credits where applicable, record a call and ledger row, retry eligible outcomes, and release reservations. The scheduled recovery command handles expired leases. |
| Dashboard | `DashboardController`, `CallFinanceService` | Returns platform counts, period comparisons, and time-bucket finance series. Finance series is limited to allowed roles. |
| Finance | `FinanceController`, `CallFinanceService` | Filters call ledger rows and organization totals; supports date/status/organization/agent/profit-or-loss filters and CSV export. Adjustments are included in effective totals. |
| Packages and wallet | `PackageController`, `WalletController` | Lists active bundles and the organization balance/transaction history. Super Admin can maintain packages. |
| Checkout and payments | `PaymentController`, `PaymentService`, `PaymentGatewayManager`, `StripePaymentGateway` | Creates a pending local payment snapshot, opens provider checkout, verifies signed webhooks, rejects mismatched event details, recognizes duplicate events, and credits the wallet atomically once. |
| Gateway settings | `PaymentGatewaySettingController`, `PaymentGatewaySettingResource` | Super Admin manages and tests provider settings. API output omits secrets and reveals only safe status/last-four details. |
| Financial corrections | `FinancialAdjustmentController`, `FinancialAdjustmentService` | Super Admin makes idempotent, reasoned corrections or reversals. Wallet balance cannot be made negative by an adjustment. |
| Audit history | `AuditEventObserver`, `AuditLogController` | Automatically records create/update/delete events for selected important models and exposes a paginated log to Super Admin. |
| Monthly report | `EmailMonthlyFinanceSummary`, `MonthlyFinanceSummary` | Scheduled monthly email summary for active Finance users. The schedule is in `routes/console.php`. |

### Campaign processing, step by step

1. The organization creates a draft campaign, chooses an eligible agent and outbound number, and uploads a CSV or XLSX file.
2. The import service validates the header and phone format (E.164), drops duplicate phone numbers, records rejected row reasons, and stores accepted contacts. It temporarily stores and then deletes the uploaded file.
3. Starting a campaign checks organization/agent/number eligibility and available wallet credits. It locks relevant rows, reserves campaign resources, marks it queued, and dispatches one queued job per pending contact.
4. A worker claims a contact under a database lock, reserves an organization call slot, and calls the fake dialer. It records an attempt and a time-limited lease.
5. When the simulated result returns, the service records status/duration, retries configured unanswered/failed results when allowed, and charges a credit for an answered/ended call if there is enough balance. The wallet update, debit transaction, call result, and ledger entry are coordinated transactionally.
6. When work finishes, is stopped, fails, or a lease expires, reserved agent/number/slot resources are released. The progress endpoint summarizes the current status; report download returns contacts and outcomes.

Campaign behavior that looks real in the UI is still a simulation. Rates, delays, retry count, and contact caps are configured in `config/campaigns.php` and environment variables.

### Checkout and wallet processing, step by step

1. An organization admin chooses an active package. The API makes a local pending payment and copies the package details into it.
2. The payment adapter creates a Stripe Checkout session using an idempotency key. The browser is redirected to the returned checkout URL.
3. Stripe calls the webhook endpoint. The backend verifies the signature and timestamp, then checks event identity, payment/session IDs, organization, amount, currency, and package.
4. A database transaction locks the payment and wallet, creates a unique wallet transaction, updates the balance, marks the payment paid, and records the webhook as processed.
5. Duplicate webhook delivery returns a duplicate/already-credited result instead of adding credits again. A mismatch is quarantined rather than credited.

The success/cancel browser page alone does not prove payment success; credits appear only after the verified webhook.

## 6. React / TypeScript structure

### Startup and navigation

`resources/views/app.blade.php` provides the HTML document and an `#app` element. Vite loads `resources/js/app.tsx`. React first checks `/api/v1/auth/me` to restore the existing session. If there is no session it displays login; if a URL includes an invitation token it displays invitation acceptance; if login requires TOTP it displays the verification form; otherwise it mounts the workspace.

`resources/js/workspace.tsx` is the app's simple route and layout controller. It reads the current URL, renders the top bar and sidebar, and chooses which page to show. It uses browser history (`pushState`/`popstate`) rather than a separate routing package. Pages are lazy-loaded, so the browser loads a page's JavaScript when it is needed. Campaign detail has its own workspace URL and page state.

### Feature folders and screens

- **`features/agents/`**: agent API wrapper and staff agent management screen.
- **`features/organizations/`**: organization API wrapper and staff organization management screen, including invitation/member operations.
- **`features/campaigns/`**: campaign API wrapper and campaign list/detail/import/actions. Shared detail UI is in `workspace/campaign-details.tsx`.
- **`features/billing/`**: API plus packages, payments, gateway settings, and organization wallet screens.
- **`features/finance/`**: finance API calls, exports, and adjustment operations; the main finance screen is `workspace/finance.tsx`.
- **`features/dashboard/`**: summary and finance-series API; the overview screen and chart are in `workspace/overview.tsx`.
- **`features/audit/`**: audit API wrapper and audit log screen.
- **`workspace/`**: layout-level/shared screens for overview, organizations, billing, finance, activity, profile, campaign detail, and reusable workspace components.
- **`shared/components/`**: common data display, form controls, dialogs, and icons.
- **`shared/query.ts`**: converts filter values to query strings. **`shared/utils.ts`** and hooks provide reusable UI behavior.
- **`types/api.ts` and `types/business.ts`**: common HTTP response/pagination types and business object shapes. These help TypeScript catch mismatches but do not replace backend validation.

Each feature's `api.ts` is a small adapter between its screen and the shared HTTP client. It names endpoints and types the response. Screens call those wrappers, keep local state for filters/forms/loading, render shared controls, and show feedback through toast notifications.

### Shared HTTP and authentication code

- **`lib/api.ts`** sends same-origin fetch requests, prepares CSRF state, includes session credentials, parses API errors, normalizes response/pagination shapes, uploads files, and downloads CSVs.
- **`lib/auth.ts`** wraps current-user/logout requests.
- **`lib/security.ts`** wraps login, TOTP, invitation acceptance, and two-factor management endpoints.
- **`workspace.tsx`** uses the signed-in user's account type, staff role, and selected organization membership to decide which sidebar links to show.

The frontend is not the source of truth for permissions. Laravel must still reject requests that the user is not allowed to make.

## 7. API areas at a glance

All application APIs are below `/api/v1`.

| API prefix | Purpose |
| --- | --- |
| `/auth` | Login, logout, current user, TOTP login verification, invitation acceptance. |
| `/admin` | Staff console. Further gated by staff role groups. |
| `/organization` | Organization packages, agents, phone numbers, wallet, payments, checkout, campaigns. |
| `/webhooks/{provider}` | Provider-signed payment callbacks, without a browser session. |
| `/health` | Simple health probe returning an OK status. |

Controllers typically use Form Requests for write validation and API Resources for consistent model output. List endpoints generally return paginated results. Exports stream CSV and sanitize spreadsheet-style formula values before writing cells.

## 8. Configuration and running the app locally

The documented local setup uses PHP 8.4, Composer, Node 22+, and Docker Compose for MySQL 8. The relevant environment settings are in `.env.example`:

- `DB_*` selects and connects to the database. The example file sets MySQL; `config/database.php` itself defaults to SQLite if the variable is absent.
- `SESSION_DRIVER=database` and `QUEUE_CONNECTION=database` make sessions and queued jobs use database tables.
- `STRIPE_SECRET` and `STRIPE_WEBHOOK_SECRET` are optional test credentials unless checkout webhooks are being exercised.
- `CAMPAIGN_*` values configure contact/import limits, retry policy, fake call delay/duration, concurrency, credit charge, and finance rates.
- `MAIL_*` controls email delivery. The example uses the log mailer, so monthly email content is logged locally unless a real mailer is configured.

The README's normal flow is: start MySQL, install Composer/NPM packages, create `.env`, generate the Laravel key, migrate and seed, build the frontend, start Laravel, run a queue worker, and run the scheduler. `php artisan migrate --seed` creates schema and demo data. `npm run build` compiles the browser code. The queue worker is needed for campaigns; the scheduler runs monthly finance summaries and minute-by-minute expired call-slot recovery.

## 9. Important design choices in everyday language

- **The server decides access.** Hiding a menu item in React does not protect the API; middleware and scope checks do.
- **Keep history instead of overwriting it.** Payments, wallet transactions, call ledger entries, and financial adjustments create a trail of what happened.
- **Make retries safe.** Idempotency keys and unique indexes help prevent duplicate payments, credits, calls, webhooks, and adjustments.
- **Use transactions and row locks for money and concurrency.** Related balance/history changes should commit together, and locks serialize competing workers.
- **Use stored snapshots for past events.** A payment keeps the package price/credits from purchase time, and a call ledger keeps the financial rates used for that call.
- **Treat files and secrets carefully.** Campaign import files are temporary; payment secrets and TOTP secrets are protected; API resources avoid exposing them.
- **This is a functional demo, not a live dialer.** The README explicitly says calling is simulated and production payments/real customer data are out of scope.

## 10. A practical reading order for learning the code

1. Read `routes/api.php` to see the API surface and who may call each route.
2. Follow one endpoint into its controller, Form Request, Resource, and model.
3. For multi-step rules, follow the service the controller calls. Good examples are `PaymentService`, `CampaignStartService`, and `CampaignExecutionService`.
4. Read the relevant migration to see which database constraints support those rules.
5. Find the matching `resources/js/features/<feature>/api.ts`, then follow the page that calls it.
6. Use the feature tests under `tests/Feature/` to see expected behavior. `tests/Integration/MySqlConcurrencyTest.php` covers important MySQL concurrency cases.

A useful first end-to-end example is checkout: `features/billing/api.ts` → `/api/v1/organization/checkout-sessions` → `PaymentController` → `PaymentService` → `PaymentGatewayManager` / `StripePaymentGateway` → signed webhook → `wallet_transactions` and `wallets`.

Another is campaign execution: campaign screen → campaign API → `CampaignController` → `CampaignStartService` → `ProcessCampaignContact` queue job → `CampaignExecutionService` → `calls`, `call_ledger_entries`, `wallet_transactions`, and campaign concurrency tables.
