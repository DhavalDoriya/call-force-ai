# Call Force AI

A Laravel API and React/TypeScript operations console for a fictional AI calling platform. Calls are simulated by a queued fake dialer; the application does not place real calls or process real customer data.

## Requirements

- PHP 8.4 with `pdo_mysql`, Composer 2, Node.js 22+, npm, and Docker Compose.
- Docker Compose provides MySQL 8. The app itself runs on the host.
- Stripe CLI is optional and only needed to forward Stripe test webhooks locally.

## Local setup

1. Copy `.env.example` to `.env`.
2. Start MySQL: `docker compose up -d mysql`.
3. Install PHP packages: `composer install`.
4. Generate the Laravel key: `php artisan key:generate`.
5. Create tables and demo accounts/data: `php artisan migrate --seed`.
6. Install and build the React app: `npm ci && npm run build`.
7. Start Laravel: `php artisan serve`.
8. In another terminal, run campaign and email jobs: `php artisan queue:work`.
9. In a separate terminal, run scheduled maintenance and monthly reports: `php artisan schedule:work`.

Open `http://127.0.0.1:8000`. For Stripe Checkout testing, put Stripe **test-mode** keys in your local `.env`, then forward events with `stripe listen --forward-to http://127.0.0.1:8000/api/v1/webhooks/stripe` and copy the printed signing secret to `STRIPE_WEBHOOK_SECRET`. Never commit real keys.

Demo passwords are `password` for every local seeded account:

| Role | Email |
| --- | --- |
| Super Admin | `admin@example.test` |
| Finance | `finance@example.test` |
| Support | `support@example.test` |
| Organization Owner | `organization.owner@example.test` |
| Organization Member (read-only) | `organization.member@example.test` |

These accounts and passwords are development-only. Run `php artisan test` for the automated suite. Tests use an in-memory SQLite database; start MySQL with `docker compose up -d mysql`, then run `vendor/bin/phpunit -c phpunit.mysql.xml` to verify concurrent webhook credits, campaign starts, call-slot limits, and uniqueness constraints against MySQL 8.

## Decisions

- Use UUID business identifiers and Laravel Eloquent, Form Requests, API Resources, and versioned routes.
- Keep staff roles explicit and enforce them in Laravel middleware/policies; frontend navigation is not authorization.
- Use Sanctum same-origin session authentication and CSRF protection; do not store bearer tokens in browser storage.
- Store monetary amounts as integer minor units. A call ledger and wallet transaction preserve the financial history.
- Record corrections as immutable financial adjustments; wallet changes also append a linked wallet transaction, and call finance reports include ledger adjustments.
- Keep payment provider integration behind an adapter. Stripe is configured in test mode; checkout/webhook effects are transactional and idempotent.
- Use a database queue and fake dialer. Database-backed locks, reservations, and call slots enforce campaign concurrency.
- Store only imported campaign contacts after parsing; never expose private file paths or full payment secrets.
- MySQL 8 is the reviewer/concurrency database; SQLite is reserved for quick isolated tests.
- Real calling, production payments, and real customer data are out of scope. TOTP uses an RFC 6238 implementation; monthly finance email targets active Finance accounts.

## Data flows

- **Checkout:** organization owner selects an active package → API stores a pending snapshot → Stripe Checkout returns a URL → signed webhook is checked → one wallet transaction and balance update commit atomically.
- **Campaign:** owner selects an eligible agent/number and imports contacts → API reports valid/rejected rows → queued jobs claim contacts under database locks → fake outcomes produce call and ledger rows → progress and CSV report are available to authorized users.
- **Finance:** call ledger entries are the reporting source → SQL filters/aggregates return paginated call rows and organization totals → CSV export uses the same filters.
- **Administration:** API responses are role- and organization-scoped; high-impact staff changes are recorded in the audit log.

## Walkthrough outline (five minutes)

1. Sign in as Super Admin; show dashboard, chart, organizations and agent operations.
2. Show package setup, gateway settings, and Super Admin TOTP enrollment/verification.
3. Sign in as Finance and Support to demonstrate allowed views and denied operations.
4. Sign in as the organization owner; inspect wallet, buy a test package, and show payment history.
5. Import a mixed-validity campaign file, start/pause/resume/stop a campaign, and download its report.
6. Show finance profit/loss filters, audit history, seeded scale, and the test result.

Before submission, confirm the GitHub repository is accessible to the reviewer and ensure the walkthrough contains no real credentials or customer data.
