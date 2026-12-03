# Call Force AI

Call Force AI is a Laravel API and React/TypeScript operations console for a simulated AI calling platform. Campaign calls use a fake dialer and generated outcomes; the application does not place real calls. Use fictional data and payment-provider test credentials for local development.

## Requirements

- PHP 8.4 and the PHP extensions required by Laravel, including `pdo_mysql` for the default MySQL setup and `pdo_sqlite` for the fast test suite.
- Composer 2.
- Node.js 22 or newer and npm (the project is locked with `package-lock.json`).
- MySQL 8.0 and Docker Compose v2, or a separate MySQL 8 server you can configure in `.env`.
- Git, if you are cloning the repository.
- Optional: Stripe CLI and Stripe test-mode API credentials for exercising Checkout webhooks.
- Optional: a Chromium browser for the Playwright end-to-end tests. Playwright can use `/usr/bin/google-chrome` or a path set in `PLAYWRIGHT_CHROMIUM_EXECUTABLE`.
- Optional: `pcntl` and Unix socket-pair support to run every process-concurrency case in the MySQL integration suite; those cases are skipped when the runtime lacks them.

## First-time setup

Run these commands from the repository root.

1. Clone the repository and enter it:

   ```sh
   git clone <repository-url>
   cd call-force-ai
   ```

2. Create your local environment file and install PHP dependencies:

   ```sh
   cp .env.example .env
   composer install
   ```

3. Start the bundled MySQL 8 database. The Compose service creates the application database and a separate test database on its first initialization:

   ```sh
   docker compose up -d mysql
   ```

   The default `.env.example` values connect to the container on `127.0.0.1:3306`. If port 3306 is already in use, set `DB_FORWARD_PORT` in `.env` to an available host port and update `DB_PORT` to the same value.

   To use an existing MySQL server instead, skip Docker and set `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, and `DB_PASSWORD` in `.env` to a database and user that already exist.

4. Generate the application encryption key:

   ```sh
   php artisan key:generate
   ```

5. Create the schema and seed the development demo data:

   ```sh
   php artisan migrate --seed
   ```

6. Install JavaScript dependencies:

   ```sh
   npm ci
   ```

7. Start the React development server with hot reload:

   ```sh
   npm run dev
   ```

   To build the frontend assets instead (for production-style local use), run:

   ```sh
   npm run build
   ```

## Run the application

Start each process in its own terminal from the repository root:

```sh
php artisan serve
```

```sh
php artisan queue:work
```

```sh
php artisan schedule:work
```

Open [http://127.0.0.1:8000](http://127.0.0.1:8000). The queue worker runs campaign jobs and queued email; the scheduler runs expired campaign-slot recovery and monthly finance summaries. The default mailer writes messages to the application log. If using `npm run dev`, keep it running in a separate terminal while developing.

### Demo accounts

The seeder creates five development accounts, 50 demo organizations, agents, packages, payments, and campaign data. Every demo account uses the password `testuser@123`.

| Role | Email |
| --- | --- |
| Super Admin | `admin@example.test` |
| Finance | `finance@example.test` |
| Support | `support@example.test` |
| Organization Owner | `organization.owner@example.test` |
| Organization Member (read-only) | `organization.member@example.test` |

These accounts and the seeded data are for local development only. Do not use the demo password outside a disposable development environment.

## Stripe test webhooks (optional)

Local Checkout/webhook testing requires Stripe test-mode credentials and the Stripe CLI. Never put live credentials in a development environment or commit credentials.

1. Add your Stripe test secret key to `STRIPE_SECRET` in `.env` and configure the Stripe gateway in the app for test mode.
2. Start the app with `php artisan serve`.
3. In another terminal, forward Stripe test events to the local webhook endpoint:

   ```sh
   stripe listen --events checkout.session.completed --forward-to http://127.0.0.1:8000/api/v1/webhooks/stripe
   ```

4. Copy the signing secret printed by `stripe listen` into `STRIPE_WEBHOOK_SECRET` in `.env`.
5. Clear cached configuration if the app has cached it, then restart the Laravel server:

   ```sh
   php artisan config:clear
   ```

The local seeded gateway is inactive until configured. Webhook processing is transactional and idempotent.

## Tests

The regular PHPUnit suite uses an in-memory SQLite database and does not need the MySQL container:

```sh
php artisan test
```

The MySQL 8 integration suite covers database-specific concurrency and uniqueness behavior. Start the bundled database first, then run:

```sh
vendor/bin/phpunit -c phpunit.mysql.xml
```

The integration configuration targets `call_force_ai_test`, not the application database. The Compose initialization script creates this database only when the MySQL data volume is initialized for the first time. If using an existing MySQL server, create the test database and grant the configured user access before running the suite. This test suite runs database migrations and modifies its test database; do not point it at data you need to keep.

Playwright end-to-end tests are optional, mock API responses, build the frontend, and start a local web server:

```sh
npm run test:e2e
```

Install a compatible Chromium browser first if one is not already available. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its executable path if it is not at `/usr/bin/google-chrome`. To use an already running app server, set `PLAYWRIGHT_BASE_URL` to its base URL.

## Configuration reference

Copy `.env.example` to `.env` and change values for your local environment. Important settings:

| Variable | Purpose | Default |
| --- | --- | --- |
| `APP_URL` | Base URL used when generating links | `http://localhost:8000` |
| `DB_*` | MySQL host, port, database, username, and password | Local Compose MySQL values |
| `QUEUE_CONNECTION` | Queue backend for campaigns and mail | `database` |
| `MAIL_MAILER` | Mail transport | `log` |
| `PAYMENT_PROVIDER` | Payment provider adapter | `stripe` |
| `STRIPE_SECRET` | Stripe secret API key | Empty |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret | Empty |
| `CAMPAIGN_FAKE_DIAL_DELAY_MS` | Delay before simulated call outcome | `3000` |
| `CAMPAIGN_FAKE_DURATION_SECONDS` | Simulated call duration | `600` |
| `CAMPAIGN_MAX_CONTACTS` | Maximum contacts allowed in an import | `5000` |
| `CAMPAIGN_MAX_IMPORT_BYTES` | Maximum uploaded import size | `10485760` (10 MiB) |
| `CAMPAIGN_DEFAULT_CONCURRENCY` | Default concurrent campaign call slots | `3` |

Other campaign simulation, retry, revenue, and cost settings are documented in `.env.example` and `config/campaigns.php`.

## Application behavior and design

- The frontend is a same-origin React application served by Laravel. API routes are versioned under `/api/v1`; Sanctum session authentication and CSRF protection are used instead of browser-stored bearer tokens.
- Staff roles and organization membership are enforced by the API, policies, and middleware. Hiding a frontend control is not authorization.
- Business records use UUID identifiers. Money is stored as integer minor units; wallet transactions, call-ledger entries, and immutable financial adjustments preserve the audit trail.
- Checkout creates a pending payment snapshot. A verified Stripe webhook applies credits once in a database transaction.
- Campaign contacts are imported from uploaded files. Queued jobs use database-backed reservations and locks; the fake dialer generates outcomes and financial ledger rows.
- MySQL 8 is the supported database for local operation and concurrency-sensitive behavior. SQLite is used for the fast PHPUnit suite.
- Real calling, live payment processing, and real customer data are outside the scope of this demo.

## Decisions

- I kept the project as a Laravel monolith to make local setup and configuration simpler. The code is split into services and payment adapters, which gives the main areas clear boundaries if they need to become separate services later.
- I kept the UI focused on the assignment workflows: organizations, agents, campaigns, payments, and finance.
- I chose Stripe Checkout in test mode. Live payment processing and a second provider such as Razorpay are out of scope; test credentials are optional and no provider secrets are committed.
- I skipped a real telephony or AI voice provider integration because it needs external accounts and can incur usage charges. Campaigns use the fake dialer so their queueing, controls, outcomes, and finance ledger can be demonstrated without placing calls.
- I implemented the queued monthly finance email, but left `MAIL_MAILER=log` as the local default because the repository has no SMTP credentials. To deliver email, configure `MAIL_MAILER` and the `MAIL_*` values in `.env`; local messages are written to the Laravel log meanwhile.
- I support CSV and `.xlsx` campaign contact imports, but keep the spreadsheet reader focused on the workbook's first sheet to avoid adding a spreadsheet package for this assignment.

## Demo walkthrough

1. Sign in as Super Admin and review the dashboard, organizations, agents, packages, gateway settings, audit history, and two-factor authentication.
2. Sign in as Finance and Support to review role-based access.
3. Sign in as the organization owner to review the wallet and payment history.
4. Import a campaign contact file, review accepted and rejected rows, and start, pause, resume, or stop the simulated campaign.
5. Review campaign progress and reports, then inspect finance filters and exports.

For product behavior and implementation context, see [`docs/system-guide.md`](docs/system-guide.md), [`docs/prd.md`](docs/prd.md), and [`docs/real-ai-calling-development-plan.md`](docs/real-ai-calling-development-plan.md).

Before sharing a repository or walkthrough, confirm the intended reviewers have access and remove credentials, private files, and any data that should not be shared.
