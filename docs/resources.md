Dhaval, this is a substantial full-stack assignment, but it is also a good opportunity to demonstrate that you understand backend architecture, financial consistency, permissions, queues and real-world business logic—not just CRUD development.

**My recommendation: build a working MVP with a strong backend and polished admin interface rather than trying to implement every feature superficially.**

The deadline is **Thursday, 3 December 2026**, so we need to prioritize carefully.

# **1. Recommended technology stack**

Since Laravel is your primary backend experience, use it as the foundation.

| Layer          | Recommended technology      | Reason                             |
| -------------- | --------------------------- | ---------------------------------- |
| Backend        | Laravel 12 or 13, PHP 8.4   | Meets Laravel 11+ requirement      |
| Frontend       | React + TypeScript + Vite   | Straightforward admin dashboard    |
| UI             | Tailwind CSS + shadcn/ui    | Professional, consistent interface |
| Database       | MySQL 8                     | Familiar and sufficient            |
| Authentication | Laravel Sanctum             | Secure API authentication          |
| Permissions    | Spatie Laravel Permission   | Role and permission management     |
| Queue          | Laravel Queue + Database    | Background campaign processing     |
| Payment        | Stripe Checkout (test mode) | Demonstrates payment integration   |
| Charts         | Recharts                    | Dashboard and finance charts       |
| CSV/Excel      | Laravel Excel               | Imports and exports                |
| Testing        | PHPUnit or Pest             | Feature and integration testing    |
| Deployment     | Docker or local setup       | Reproducible environment           |

# **2. Architecture**

Keep the project organized into independent business modules.

**React Admin Panel**

Dashboard · Organizations · Agents · Packages · Finance · Campaigns

REST API · Sanctum Authentication

**Laravel Backend**

Controllers · Services · Policies · Form Requests · Events

**MySQL**

Business data · Ledger · Transactions

**Queue Workers**

Campaigns · Webhooks · Emails

**External Integrations**

Stripe Test Mode · Fake Dialer · File Storage

The important design decision: keep business logic out of controllers. For example, wallet credits should be handled by a dedicated payment and wallet service, not directly inside a webhook controller.

# **3. Database design**

I would start with the following tables.

| Module             | Tables                                     | Important fields                                 |
| ------------------ | ------------------------------------------ | ------------------------------------------------ |
| Authentication     | users, roles, permissions, model_has_roles | email, password, role                            |
| Organizations      | organizations                              | name, status, features, deleted_at               |
| Agents             | agents                                     | organization_id, name, phone, voice, languages   |
| Packages           | packages                                   | name, price, credits, status                     |
| Payments           | payments, webhook_events                   | organization_id, package_id, gateway_id, status  |
| Wallet             | wallets, wallet_transactions               | organization_id, balance, amount, type           |
| Finance            | call_transactions                          | organization_id, agent_id, cost, revenue, profit |
| Campaigns          | campaigns, campaign_contacts               | organization_id, agent_id, status                |
| Campaign execution | campaign_contact_attempts                  | contact_id, attempt_number, duration, result     |
| Security           | audit_logs                                 | user_id, action, entity_type, entity_id          |

A few important database decisions:

- Store financial amounts as integer minor currency units (paise/cents), not floating-point values.
- Use database transactions for wallet credits and debits.
- Make Stripe webhook event IDs unique.
- Store wallet transaction history rather than relying only on the current wallet balance.
- Index frequently filtered columns such as `organization_id`, `status`, `created_at` and `agent_id`.
- Use soft deletes for organizations.

## **Critical business logic**

These are the areas where you can distinguish yourself from other candidates.

**A. Payment idempotency**

```
Stripe webhook received
       |
       v
Verify Stripe signature
       |
       v
Find webhook event ID
       |
       v
Already processed?
    /       \
  Yes        No
   |          |
 Return    Begin DB transaction
              |
         Lock wallet row
              |
         Create wallet transaction
              |
         Update wallet balance
              |
         Mark webhook processed
              |
         Commit transaction
```

A duplicate webhook must never create another wallet credit.

**B. Campaign execution**

Use a campaign state machine:

| Current state | Allowed action   | New state |
| ------------- | ---------------- | --------- |
| Draft         | Start            | Queued    |
| Queued        | Begin processing | Running   |
| Running       | Pause            | Paused    |
| Paused        | Resume           | Running   |
| Running       | Stop             | Stopped   |
| Queued        | Stop             | Stopped   |

Each queued job should check the campaign status and organization concurrency limit before dialing a contact.

Use database-level constraints or locking to prevent two active campaigns from dialing the same organization number. Also enforce one active campaign per agent.

**C. Finance calculations**

\\[ Profit = Revenue - Cost \\]

\\[ Margin\\% = \frac{Profit}{Revenue}\times100 \\]

Handle zero revenue separately to avoid division errors.

Keep a per-call ledger as the source of truth for finance reports.

# **4. Implementation priority**

I would organize the work in this order.

| Priority | Module                | What must work                                                |
| -------- | --------------------- | ------------------------------------------------------------- |
| P0       | Authentication        | Admin login, three roles, API authorization                   |
| P0       | Organizations         | CRUD, filters, pagination, status management                  |
| P0       | Agents                | CRUD and organization association                             |
| P0       | Dashboard             | All requested KPIs and revenue/cost chart                     |
| P0       | Packages              | CRUD and package purchase                                     |
| P0       | Payments              | Stripe Checkout, webhook verification, idempotency            |
| P0       | Finance               | Call ledger, filters, totals, CSV                             |
| P1       | Campaigns             | CSV import, validation, fake dialer, queue, pause/resume/stop |
| P1       | Seeders               | 50 organizations, 200 agents, 20,000 transactions             |
| P1       | Testing               | Permissions, webhooks, finance, campaign controls             |
| P2       | Audit logging         | Track administrative actions                                  |
| P2       | 2FA                   | Additional admin authentication                               |
| P2       | Monthly finance email | Scheduled report                                              |

Do not spend time implementing the bonus features before all P0 requirements work.

# **5. Two-day execution schedule**

Suggested schedule, starting Tuesday, 1 December 2026

**Day 1 — Tuesday, 1 December**

Foundation and core modules

- Repository and project setup.
- Database schema and migrations.
- Authentication and role permissions.
- Organization and agent CRUD.
- Package management.
- Seeders.
- Dashboard layout and core statistics.

**Day 2 — Wednesday, 2 December**

Business logic and integrations

- Stripe Checkout and webhook idempotency.
- Wallet transactions.
- Finance ledger and calculations.
- Campaign import and fake dialer.
- Queue processing and campaign controls.
- Feature tests.
- CSV exports and UI polishing.

**Day 3 — Thursday, 3 December**

Submission and verification

- Fix critical bugs.
- Verify all demo accounts.
- Review README and `.env.example`.
- Run all migrations and seeders on a clean database.
- Record five-minute walkthrough.
- Verify repository access and submit.

# **6. What the reviewer should see**

The quality of the admin panel matters. Aim for a clean SaaS-style interface.

[Dark Admin Dashboard UI — Clean, Scalable & Data-Focused by MD AL AMIN on Dribbble](https://images.openai.com/static-rsc-4/rV7s38fTQkbPIRiAIaiaemhgq-2up5sB0IG0OhttJDtEzPCuHrPXlB_TUUhjZuGnEvojzbdPANN5hYrjPxZBaJ7WkYigf_Q01WDa8YRWLUR0fz8QgzEy6g6hGEagqzr3_jW-NqwzK5HYysMprGsgHq9WhKo_jYZq3KpVSBw4mAQ?purpose=inline)

**Dashboard**

KPI cards, revenue chart, recent activity.

[SaaS Admin Dashboard for Multi-Tenant Platform UX/UI Design by Atiq Ahmad on Dribbble](https://images.openai.com/static-rsc-4/aYYc9piid7hOMUHTBWGtTae-V1KxVMSRXrhF139g4uJmPhfXS_hn6r5hhs8OM9Px95xt9qLakp-K9m-wUXW3_dqtKHNesjoTvPbXbmwtbPzvr43QAUOYAiWmSV_L_uCMrHhSI3s2Lxc_W2MIZX3bg_PW9VlPk9h1w3vuvcHKr5U?purpose=inline)

**Organizations**

Search, filters, status badges and bulk actions.

[Monny - Finance Platform - Transaction Details by Barly Design for Uxerflow on Dribbble](https://images.openai.com/static-rsc-4/cO6UkNiOtuMty8DcJHjLLEfGma6WZbMV4mUqu1ud5HMPgAL8yx9JeLBbsLvtoXyz13F0mxX4G3s5F-c-GKAefs4BqamQr6kV4WkSUsJwzT4ecv6rt5tS-BXRNs7vzJpqipFqBxKoNBWQdvX2HWu5f_dn9GjOD4Y8gcGYb2GaEr4?purpose=inline)

**Finance**

Call ledger, profit/loss and margin analysis.

[UCALL - Callbot AI Auto Call](https://images.openai.com/static-rsc-4/UJZZAmvwF3vm5xsiR3KXXVSgFX2Sy6LwanQ3iuHlQ5d4y8BZHAoJzZReuSE20GlXjx6HWALe5k8i5Ef9UpusBmT3lcyCPFOWnVrUD0V85ThrmnPY6hkexvpTbOw-v0YuZxzGv4BXZa_ObdLJRp-tX3iQDnFEXPBqdvuCvKPraiA?purpose=inline)

**Campaigns**

Progress, contact statuses and campaign controls.

These are visual directions, not designs to copy.

# **7. Git commit strategy**

The assignment explicitly asks for commits made as you work.

Use meaningful, incremental commits:

```
chore: initialize Laravel and React application
feat: implement admin authentication and RBAC
feat: add organization management APIs
feat: implement agent management
feat: add package and wallet management
feat: integrate Stripe Checkout and webhooks
feat: implement call transaction ledger
feat: add campaign import and contact validation
feat: implement queued fake dialer
feat: add campaign pause resume and stop
feat: add dashboard statistics and charts
test: add payment finance and campaign feature tests
docs: add setup instructions and architecture decisions
```

# **8. What I would emphasize in the README**

Include a short Decisions section with genuine technical trade-offs.

| Decision                         | Explanation                                                 |
| -------------------------------- | ----------------------------------------------------------- |
| Fake dialer                      | Real telephony integration is outside the assignment scope. |
| Database queue                   | Easy local setup without requiring Redis.                   |
| Integer currency                 | Prevents floating-point financial inaccuracies.             |
| Immutable ledger records         | Preserves transaction history.                              |
| Unique webhook event IDs         | Prevents duplicate wallet credits.                          |
| Database-backed campaign locking | Helps maintain campaign execution consistency.              |
| Paginated API responses          | Prevents loading thousands of records into the browser.     |

Also include demo credentials for Super Admin, Finance and Support, plus the exact setup commands.

## **My most important advice**

There are three things I would focus on to improve your chances of reaching Round 2:

1. **Financial correctness:** The reviewer should be able to purchase credits, trigger a duplicate webhook, and verify that the wallet was only credited once.
2. **Authorization:** Support must not be able to access finance operations simply by manually calling an API endpoint.
3. **Campaign logic:** Demonstrate that pause, resume and stop actually affect queued execution, rather than just changing a status field.

A beautiful dashboard with broken business logic will not be as convincing as a simpler dashboard with reliable business logic.

**Let's start with the database schema, API contracts and Laravel project structure.** That foundation will make the rest of the implementation much faster and reduce mistakes.

They want you to build **an Admin Management Panel for an AI Calling SaaS Platform**, NOT an actual AI calling application.

Think of it like the admin panel of a company that sells AI voice-calling services to other businesses.

## **1. First understand the business**

Imagine Rockfort has a product called **Call Force AI**.

Different businesses use this product to make automated AI phone calls.

For example:

- A real estate company wants AI to call potential customers.
- A hospital wants AI to call patients for appointment reminders.
- A sales company wants AI to call leads.

Each business:

1. Creates an organization account.
2. Creates AI voice agents.
3. Purchases credit packages.
4. Uses credits when calls happen.
5. Pays the platform for using its services.

Rockfort employees manage everything through the Super Admin Panel.

## **2. What exactly do you need to build?**

Think of it as a normal SaaS admin panel with these modules:

| Module        | What you need to build               | Example                                    |
| ------------- | ------------------------------------ | ------------------------------------------ |
| Login & Roles | Admin authentication and permissions | Super Admin, Finance, Support              |
| Dashboard     | Business statistics                  | Total organizations, revenue, profit       |
| Organizations | Organization CRUD                    | Add, edit, activate, deactivate businesses |
| Agents        | AI agent CRUD                        | Create an agent named Sales Assistant      |
| Packages      | Package management                   | 1,000 credits for ₹500                     |
| Payments      | Payment integration                  | Buy credits using Stripe                   |
| Wallet        | Credit management                    | Organization has 500 credits               |
| Finance       | Revenue and cost tracking            | 100 calls, ₹200 revenue, ₹80 cost          |
| Campaigns     | Manage outbound campaigns            | Upload contacts and simulate calls         |
| Reports       | CSV/Excel exports                    | Download financial and campaign reports    |

## **3. Do you actually need to implement AI calling?**

No actual AI or telephony required

This is probably the most important part of the assignment.

They explicitly mention:

> using a fake dialer that randomly answers, declines, fails or goes unanswered.

This means you need to **simulate phone calls using backend code**.

For example:

**Example: Outbound campaign**

Campaign: Real Estate Leads

Agent: Sales Assistant

Total contacts: 5

+91 9876543210

Answered / Ended

+91 9876543211

Declined

+91 9876543212

Unanswered

+91 9876543213

Failed

+91 9876543214

Answered / Ended

These outcomes are generated by your Laravel fake dialer, not real phone calls.

**Campaign controls**

Running

Pause

Stop

You need to implement:

- Upload CSV/Excel contacts.
- Validate phone numbers.
- Add contacts to a queue.
- Simulate calling each contact.
- Randomly generate call outcomes.
- Track attempts and duration.
- Allow pause, resume and stop.
- Prevent too many simultaneous calls.

No actual AI voice model, SIP integration, phone provider or real telephone calls.

## **4. What does the complete system look like?**

**Rockfort Staff**

Super Admin · Finance · Support

**Call Force AI Admin Panel**

Manage all organizations and business operations

**Organizations**

Businesses

**AI Agents**

Voice agent settings

**Packages & Wallet**

Credits and payments

**Finance**

Revenue and costs

**Campaign Management**

Fake outbound calling and queue processing

## **5. How much development is actually required?**

| Feature            | Complexity  | Actual implementation                 |
| ------------------ | ----------- | ------------------------------------- |
| Authentication     | Easy        | Login, roles, permissions             |
| Organizations CRUD | Easy        | Standard Laravel CRUD                 |
| Agents CRUD        | Easy        | Standard Laravel CRUD                 |
| Packages CRUD      | Easy        | Standard Laravel CRUD                 |
| Dashboard          | Medium      | Aggregate database queries            |
| Payments           | Medium      | Stripe Checkout + webhook             |
| Wallet             | Medium      | Credit/debit transaction logic        |
| Finance            | Medium      | Calculations and reports              |
| Campaigns          | High        | Queues, concurrency, state management |
| Seeders            | Easy–Medium | Generate demo data                    |
| Tests              | Medium      | Verify business rules                 |

**My interpretation:** Approximately 70–80% of the assignment is SaaS administration, database management and business logic. The more technically challenging parts are payment idempotency, finance calculations and campaign queue processing.

The project is essentially a **Laravel + React SaaS admin dashboard with simulated AI calling functionality**, not a real AI calling product.

That's what you should build.

## **1. What to Build**

- **Admin Authentication:** Login with Super Admin, Finance and Support roles.
- **Dashboard:** Organizations, agents, calls, revenue, cost and profit statistics.
- **Organizations:** Complete CRUD, filters, pagination, bulk actions and exports.
- **AI Agents:** Create and manage voice agents and their configurations.
- **Packages & Wallet:** Manage credit packages, purchases and organization balances.
- **Payments:** Stripe test-mode checkout and wallet crediting.
- **Finance:** Per-call revenue, cost, profit/loss and reports.
- **Campaigns:** Upload contacts, simulate outbound calls using a fake dialer, manage queues and track progress.
- **Seeders:** Generate demo data for 50 organizations, 200 agents and 20,000 transactions.

## **2. What They Want to Test or See**

- Your Laravel and React/TypeScript development skills.
- Database design, relationships, indexing and query optimization.
- Proper CRUD, server-side pagination, filtering and API development.
- Authentication, role-based permissions and API security.
- Payment integration and webhook idempotency.
- Financial calculations and transaction consistency.
- Queue jobs, concurrency handling and campaign state management.
- Clean UI/UX, working features and automated tests.
- Your ability to explain technical decisions and business logic.

## **3. What You Need to Take Care Of**

- No real AI calling integration is required; use a fake dialer.
- Never credit the wallet twice for the same payment webhook.
- Store money as integer paise/cents, not floating-point values.
- Enforce permissions on backend APIs, not just the frontend.
- Prevent duplicate contacts and invalid phone numbers.
- Enforce campaign concurrency and active-campaign restrictions.
- Implement pause, resume and stop with actual queue execution controls.
- Avoid N+1 queries and add appropriate database indexes.
- Encrypt gateway credentials and never expose full secret keys.
- Include tests, demo accounts, `.env.example` and setup instructions.
- Maintain meaningful Git commits throughout development.
- Record a five-minute project walkthrough.

**Main goal:** Build a working SaaS management panel with reliable backend business logic, not an actual AI calling platform.


# **Complete Database Schema – Call Force AI**

For this assignment, I recommend **Laravel + MySQL 8 + Eloquent ORM**, using a relational database with proper foreign keys, indexes and transaction handling.

The database should support the complete platform:

- Admin users and permissions.
- Organizations and their AI agents.
- Packages, payments and credit wallets.
- Call records and financial transactions.
- Outbound campaigns and contact imports.
- Queue processing and concurrency management.
- Audit logs and administrative activities.

I'll separate the schema into modules so you can implement it using individual Laravel migrations.

## **1. Database overview**

Recommended architecture

| Module                 | Tables | Purpose                           |
| ---------------------- | ------ | --------------------------------- |
| Laravel default        | 9      | Framework infrastructure          |
| Authentication & RBAC  | 6      | Login, roles and permissions      |
| Organizations          | 2      | Business management               |
| Phone numbers & agents | 2      | AI agent configuration            |
| Packages & payments    | 4      | Pricing and payment gateway       |
| Wallet                 | 2      | Credit management                 |
| Calls & finance        | 2      | Call history and financial ledger |
| Campaigns              | 5      | Contact imports and calling       |
| Audit & notifications  | 2      | Security and activity tracking    |
| **Total**              | **34** | **Complete proposed schema**      |

Some tables are conditional on the Laravel packages and database drivers you select. For example, Sanctum and Spatie introduce their own tables; the database queue and cache tables are needed only when using those database drivers. Laravel documents these storage requirements.&#x20;

[image](https://www.google.com/s2/favicons?domain=https://laravel.com\&sz=32)

Laravel+3



## **2. Laravel default tables**

These are framework infrastructure tables. Keep them separate from the actual business logic.

### **2.1&#x20;**`users`

Admin and organization user accounts.

| Column                    | Type                | Description              |
| ------------------------- | ------------------- | ------------------------ |
| id                        | BIGINT UNSIGNED PK  | User ID                  |
| name                      | VARCHAR(255)        | Full name                |
| email                     | VARCHAR(255) UNIQUE | Login email              |
| email_verified_at         | TIMESTAMP NULL      | Email verification       |
| password                  | VARCHAR(255)        | Hashed password          |
| two_factor_secret         | TEXT NULL           | Encrypted 2FA secret     |
| two_factor_recovery_codes | TEXT NULL           | Encrypted recovery codes |
| two_factor_confirmed_at   | TIMESTAMP NULL      | 2FA confirmation         |
| account_type              | VARCHAR(30)         | staff / organization     |
| status                    | VARCHAR(20)         | active / inactive        |
| last_login_at             | TIMESTAMP NULL      | Last login               |
| last_login_ip             | VARCHAR(45) NULL    | IP address               |
| remember_token            | VARCHAR(100) NULL   | Remember-me token        |
| created_at                | TIMESTAMP           | Creation                 |
| updated_at                | TIMESTAMP           | Modification             |

The standard Laravel user migration includes the basic login fields. The 2FA and account fields are application additions.

### **2.2&#x20;**`password_reset_tokens`

| Column     | Type            | Description      |
| ---------- | --------------- | ---------------- |
| email      | VARCHAR(255) PK | User email       |
| token      | VARCHAR(255)    | Reset token hash |
| created_at | TIMESTAMP NULL  | Creation time    |

### **2.3&#x20;**`sessions`

| Column        | Type                 | Description             |
| ------------- | -------------------- | ----------------------- |
| id            | VARCHAR(255) PK      | Session identifier      |
| user_id       | BIGINT UNSIGNED NULL | User ID                 |
| ip_address    | VARCHAR(45) NULL     | Client IP               |
| user_agent    | TEXT NULL            | Browser information     |
| payload       | LONGTEXT             | Session data            |
| last_activity | INT                  | Last activity timestamp |

Index: `user_id`, `last_activity`.

### **2.4&#x20;**`cache`

| Column     | Type            | Description          |
| ---------- | --------------- | -------------------- |
| key        | VARCHAR(255) PK | Cache key            |
| value      | MEDIUMTEXT      | Cached value         |
| expiration | INT             | Expiration timestamp |

### **2.5&#x20;**`cache_locks`

| Column     | Type            | Description          |
| ---------- | --------------- | -------------------- |
| key        | VARCHAR(255) PK | Lock key             |
| owner      | VARCHAR(255)    | Lock owner           |
| expiration | INT             | Expiration timestamp |

### **2.6&#x20;**`jobs`

Used for Laravel database queue processing.

| Column       | Type               | Description        |
| ------------ | ------------------ | ------------------ |
| id           | BIGINT UNSIGNED PK | Job ID             |
| queue        | VARCHAR(255) INDEX | Queue name         |
| payload      | LONGTEXT           | Serialized job     |
| attempts     | TINYINT UNSIGNED   | Attempts           |
| reserved_at  | INT UNSIGNED NULL  | Reservation time   |
| available_at | INT UNSIGNED       | Available time     |
| created_at   | INT UNSIGNED       | Creation timestamp |

### **2.7&#x20;**`job_batches`

| Column         | Type            | Description        |
| -------------- | --------------- | ------------------ |
| id             | VARCHAR(255) PK | Batch ID           |
| name           | VARCHAR(255)    | Batch name         |
| total_jobs     | INT             | Total jobs         |
| pending_jobs   | INT             | Pending jobs       |
| failed_jobs    | INT             | Failed jobs        |
| failed_job_ids | LONGTEXT        | Failed job IDs     |
| options        | MEDIUMTEXT NULL | Batch options      |
| cancelled_at   | INT NULL        | Cancellation time  |
| created_at     | INT             | Creation timestamp |
| finished_at    | INT NULL        | Completion time    |

### **2.8&#x20;**`failed_jobs`

| Column     | Type                | Description   |
| ---------- | ------------------- | ------------- |
| id         | BIGINT UNSIGNED PK  | ID            |
| uuid       | VARCHAR(255) UNIQUE | Job UUID      |
| connection | TEXT                | Connection    |
| queue      | TEXT                | Queue         |
| payload    | LONGTEXT            | Job payload   |
| exception  | LONGTEXT            | Error details |
| failed_at  | TIMESTAMP           | Failure time  |

### **2.9&#x20;**`migrations`

| Column    | Type            | Description        |
| --------- | --------------- | ------------------ |
| id        | INT UNSIGNED PK | ID                 |
| migration | VARCHAR(255)    | Migration filename |
| batch     | INT             | Batch number       |

These framework tables should be generated using Laravel's migration commands rather than manually maintaining them.

## **3. Authentication and role permissions**

Use Laravel Sanctum for API authentication and Spatie Laravel Permission for role-based permissions.

### **3.1&#x20;**`roles`

| Column     | Type               | Description  |
| ---------- | ------------------ | ------------ |
| id         | BIGINT UNSIGNED PK | ID           |
| name       | VARCHAR(255)       | Role name    |
| guard_name | VARCHAR(255)       | web / api    |
| created_at | TIMESTAMP          | Creation     |
| updated_at | TIMESTAMP          | Modification |

Seed these roles:

- super-admin
- finance
- support

You can also add organization-admin and organization-member for organization-side access.

### **3.2&#x20;**`permissions`

| Column     | Type               | Description     |
| ---------- | ------------------ | --------------- |
| id         | BIGINT UNSIGNED PK | ID              |
| name       | VARCHAR(255)       | Permission name |
| guard_name | VARCHAR(255)       | Guard           |
| created_at | TIMESTAMP          | Creation        |
| updated_at | TIMESTAMP          | Modification    |

Example permissions:

```
dashboard.view

organizations.view
organizations.create
organizations.update
organizations.delete
organizations.export

agents.view
agents.create
agents.update
agents.delete

packages.view
packages.create
packages.update
packages.delete

payments.view

finance.view
finance.export

campaigns.view
campaigns.create
campaigns.update
campaigns.stop
campaigns.export
```

### **3.3&#x20;**`model_has_permissions`

| Column        | Type               |
| ------------- | ------------------ |
| permission_id | BIGINT UNSIGNED FK |
| model_type    | VARCHAR(255)       |
| model_id      | BIGINT UNSIGNED    |

Composite primary key: `permission_id, model_id, model_type`.

### **3.4&#x20;**`model_has_roles`

| Column     | Type               |
| ---------- | ------------------ |
| role_id    | BIGINT UNSIGNED FK |
| model_type | VARCHAR(255)       |
| model_id   | BIGINT UNSIGNED    |

Composite primary key: `role_id, model_id, model_type`.

### **3.5&#x20;**`role_has_permissions`

| Column        | Type               |
| ------------- | ------------------ |
| permission_id | BIGINT UNSIGNED FK |
| role_id       | BIGINT UNSIGNED FK |

Composite primary key: `permission_id, role_id`.

### **3.6&#x20;**`personal_access_tokens`

Laravel Sanctum table.

| Column         | Type               | Description       |
| -------------- | ------------------ | ----------------- |
| id             | BIGINT UNSIGNED PK | ID                |
| tokenable_type | VARCHAR(255)       | Model type        |
| tokenable_id   | BIGINT UNSIGNED    | User ID           |
| name           | VARCHAR(255)       | Token name        |
| token          | VARCHAR(64) UNIQUE | Hashed token      |
| abilities      | TEXT NULL          | Token permissions |
| last_used_at   | TIMESTAMP NULL     | Last used         |
| expires_at     | TIMESTAMP NULL     | Expiration        |
| created_at     | TIMESTAMP          | Creation          |
| updated_at     | TIMESTAMP          | Modification      |

## **4. Organizations module**

### **4.1&#x20;**`organizations`

This is one of the most important tables.

Every business using Call Force AI gets one organization record.

| Column                | Type                    | Description                   |
| --------------------- | ----------------------- | ----------------------------- |
| id                    | BIGINT UNSIGNED PK      | Organization ID               |
| code                  | VARCHAR(50) UNIQUE      | Organization code             |
| name                  | VARCHAR(255)            | Business name                 |
| slug                  | VARCHAR(255) UNIQUE     | URL-friendly name             |
| legal_name            | VARCHAR(255) NULL       | Legal business name           |
| email                 | VARCHAR(255)            | Business email                |
| phone                 | VARCHAR(20) NULL        | Contact number                |
| website               | VARCHAR(255) NULL       | Website                       |
| address_line_1        | VARCHAR(255) NULL       | Address                       |
| address_line_2        | VARCHAR(255) NULL       | Additional address            |
| city                  | VARCHAR(100) NULL       | City                          |
| state                 | VARCHAR(100) NULL       | State                         |
| postal_code           | VARCHAR(20) NULL        | Postal code                   |
| country_code          | CHAR(2)                 | Country code                  |
| timezone              | VARCHAR(100)            | Timezone                      |
| currency              | CHAR(3)                 | Default currency              |
| status                | VARCHAR(30)             | active / inactive / suspended |
| sms_enabled           | BOOLEAN                 | SMS feature                   |
| call_transfer_enabled | BOOLEAN                 | Call transfer feature         |
| caller_memory_enabled | BOOLEAN                 | Caller memory feature         |
| max_concurrent_calls  | SMALLINT UNSIGNED       | Maximum concurrent calls      |
| notes                 | TEXT NULL               | Admin notes                   |
| created_by            | BIGINT UNSIGNED FK NULL | Admin user                    |
| deleted_at            | TIMESTAMP NULL          | Soft delete                   |
| created_at            | TIMESTAMP               | Creation                      |
| updated_at            | TIMESTAMP               | Modification                  |

Recommended indexes:

```
UNIQUE(code)
UNIQUE(slug)
INDEX(status, created_at)
INDEX(created_at)
```

The feature columns let you filter organizations by SMS, call transfer and caller memory.

### **4.2&#x20;**`organization_users`

Connects organization accounts with their users.

One organization can have multiple users.

| Column          | Type                    | Description                 |
| --------------- | ----------------------- | --------------------------- |
| id              | BIGINT UNSIGNED PK      | ID                          |
| organization_id | BIGINT UNSIGNED FK      | Organization                |
| user_id         | BIGINT UNSIGNED FK      | User                        |
| role            | VARCHAR(30)             | owner / admin / member      |
| status          | VARCHAR(20)             | invited / active / inactive |
| invited_by      | BIGINT UNSIGNED FK NULL | Inviting user               |
| joined_at       | TIMESTAMP NULL          | Joining date                |
| created_at      | TIMESTAMP               | Creation                    |
| updated_at      | TIMESTAMP               | Modification                |

Unique constraint:

```
UNIQUE(organization_id, user_id)
```

## **5. Phone numbers and AI agents**

### **5.1&#x20;**`organization_phone_numbers`

This table stores phone numbers belonging to an organization. It also allows an organization to select an outbound caller ID for campaigns.

| Column          | Type               | Description               |
| --------------- | ------------------ | ------------------------- |
| id              | BIGINT UNSIGNED PK | ID                        |
| organization_id | BIGINT UNSIGNED FK | Organization              |
| phone_e164      | VARCHAR(16)        | Phone number              |
| label           | VARCHAR(100) NULL  | Number label              |
| direction       | VARCHAR(20)        | inbound / outbound / both |
| provider        | VARCHAR(50) NULL   | Provider name             |
| status          | VARCHAR(20)        | active / inactive         |
| is_default      | BOOLEAN            | Default number            |
| verified_at     | TIMESTAMP NULL     | Verification              |
| created_at      | TIMESTAMP          | Creation                  |
| updated_at      | TIMESTAMP          | Modification              |

Unique constraint:

```
UNIQUE(organization_id, phone_e164)
```

### **5.2&#x20;**`agents`

Every organization can create multiple AI voice agents.

| Column                | Type                    | Description               |
| --------------------- | ----------------------- | ------------------------- |
| id                    | BIGINT UNSIGNED PK      | Agent ID                  |
| organization_id       | BIGINT UNSIGNED FK      | Organization              |
| code                  | VARCHAR(50) UNIQUE      | Agent code                |
| name                  | VARCHAR(255)            | Agent name                |
| description           | TEXT NULL               | Description               |
| phone_number          | VARCHAR(16) NULL        | Assigned phone number     |
| voice_provider        | VARCHAR(100) NULL       | Voice provider            |
| voice_id              | VARCHAR(255) NULL       | Voice identifier          |
| voice_name            | VARCHAR(255) NULL       | Voice name                |
| languages             | JSON                    | Supported languages       |
| call_direction        | VARCHAR(20)             | inbound / outbound / both |
| call_type             | VARCHAR(20)             | sip / web                 |
| status                | VARCHAR(20)             | active / inactive / draft |
| call_transfer_enabled | BOOLEAN                 | Enable transfers          |
| transfer_phone_e164   | VARCHAR(16) NULL        | Transfer number           |
| transfer_rules        | JSON NULL               | Transfer conditions       |
| caller_memory_enabled | BOOLEAN                 | Memory setting            |
| settings              | JSON NULL               | Additional configuration  |
| created_by            | BIGINT UNSIGNED FK NULL | Created by                |
| created_at            | TIMESTAMP               | Creation                  |
| updated_at            | TIMESTAMP               | Modification              |
| deleted_at            | TIMESTAMP NULL          | Soft delete               |

Recommended indexes:

```
INDEX(organization_id, status)
INDEX(organization_id, call_direction)
INDEX(organization_id, call_type)
UNIQUE(code)
```

`languages` example:

```
["en", "hi", "gu"]
```

`transfer_rules` example:

```
{
  "enabled": true,
  "conditions": ["customer_requests_human"],
  "fallback_number": "+919876543210"
}
```

## **6. Packages and payment module**

### **6.1&#x20;**`packages`

Admin creates credit packages that organizations can purchase.

| Column        | Type               | Description          |
| ------------- | ------------------ | -------------------- |
| id            | BIGINT UNSIGNED PK | Package ID           |
| name          | VARCHAR(255)       | Package name         |
| code          | VARCHAR(50) UNIQUE | Package code         |
| description   | TEXT NULL          | Package description  |
| price_minor   | BIGINT UNSIGNED    | Price in paise/cents |
| currency      | CHAR(3)            | INR / USD            |
| credits       | BIGINT UNSIGNED    | Credits provided     |
| validity_days | INT UNSIGNED NULL  | Package validity     |
| status        | VARCHAR(20)        | active / inactive    |
| is_featured   | BOOLEAN            | Featured package     |
| sort_order    | INT                | Display order        |
| created_at    | TIMESTAMP          | Creation             |
| updated_at    | TIMESTAMP          | Modification         |
| deleted_at    | TIMESTAMP NULL     | Soft delete          |

Example:

| Package      | Price  | Credits |
| ------------ | ------ | ------- |
| Starter      | ₹499   | 1,000   |
| Growth       | ₹999   | 2,500   |
| Professional | ₹1,999 | 6,000   |

Store ₹499 as `49900` in `price_minor`.

### **6.2&#x20;**`payment_gateway_settings`

Stores Stripe or Razorpay configuration.

| Column                   | Type                    | Description              |
| ------------------------ | ----------------------- | ------------------------ |
| id                       | BIGINT UNSIGNED PK      | ID                       |
| provider                 | VARCHAR(30)             | stripe / razorpay        |
| environment              | VARCHAR(20)             | test / live              |
| publishable_key          | TEXT NULL               | Public key               |
| secret_key_encrypted     | TEXT                    | Encrypted secret key     |
| webhook_secret_encrypted | TEXT                    | Encrypted webhook secret |
| secret_key_last_four     | VARCHAR(4) NULL         | Key identification       |
| is_active                | BOOLEAN                 | Gateway active status    |
| created_by               | BIGINT UNSIGNED FK NULL | Admin                    |
| last_rotated_at          | TIMESTAMP NULL          | Key rotation             |
| created_at               | TIMESTAMP               | Creation                 |
| updated_at               | TIMESTAMP               | Modification             |

**Security:** Encrypt secret values using Laravel encryption casts. Never return encrypted credentials or complete keys from API responses. Only return safe metadata such as provider, environment, status and last four characters.

### **6.3&#x20;**`payments`

Stores every organization package purchase.

| Column                | Type                    | Description                        |
| --------------------- | ----------------------- | ---------------------------------- |
| id                    | BIGINT UNSIGNED PK      | Payment ID                         |
| organization_id       | BIGINT UNSIGNED FK      | Organization                       |
| package_id            | BIGINT UNSIGNED FK NULL | Purchased package                  |
| created_by            | BIGINT UNSIGNED FK NULL | Purchasing user                    |
| gateway_setting_id    | BIGINT UNSIGNED FK NULL | Gateway                            |
| gateway               | VARCHAR(30)             | stripe / razorpay                  |
| checkout_session_id   | VARCHAR(255) NULL       | Stripe session ID                  |
| payment_intent_id     | VARCHAR(255) NULL       | Stripe payment intent              |
| gateway_payment_id    | VARCHAR(255) NULL       | Gateway payment ID                 |
| package_name_snapshot | VARCHAR(255)            | Purchased package name             |
| amount_minor          | BIGINT UNSIGNED         | Amount paid                        |
| currency              | CHAR(3)                 | Currency                           |
| credits_purchased     | BIGINT UNSIGNED         | Credits purchased                  |
| status                | VARCHAR(30)             | pending / paid / failed / refunded |
| paid_at               | TIMESTAMP NULL          | Payment completion                 |
| expires_at            | TIMESTAMP NULL          | Checkout expiry                    |
| failure_reason        | TEXT NULL               | Failure details                    |
| metadata              | JSON NULL               | Additional gateway data            |
| created_at            | TIMESTAMP               | Creation                           |
| updated_at            | TIMESTAMP               | Modification                       |

Important indexes:

```
INDEX(organization_id, status)
INDEX(organization_id, created_at)
UNIQUE(checkout_session_id)
UNIQUE(payment_intent_id)
UNIQUE(gateway_payment_id)
```

The package name, price and credits are stored as snapshots because package pricing might change later.

### **6.4&#x20;**`webhook_events`

This table is essential for preventing duplicate payment credits.

| Column        | Type                    | Description                                |
| ------------- | ----------------------- | ------------------------------------------ |
| id            | BIGINT UNSIGNED PK      | ID                                         |
| provider      | VARCHAR(30)             | Stripe / Razorpay                          |
| event_id      | VARCHAR(255)            | Unique gateway event ID                    |
| event_type    | VARCHAR(255)            | Event type                                 |
| payment_id    | BIGINT UNSIGNED FK NULL | Related payment                            |
| payload       | JSON NULL               | Event payload                              |
| status        | VARCHAR(20)             | received / processing / processed / failed |
| attempts      | INT UNSIGNED            | Processing attempts                        |
| processed_at  | TIMESTAMP NULL          | Processing completion                      |
| error_message | TEXT NULL               | Error                                      |
| created_at    | TIMESTAMP               | Creation                                   |
| updated_at    | TIMESTAMP               | Modification                               |

**Important constraint:**

```
UNIQUE(provider, event_id)
```

This prevents the same gateway event from being registered twice. Also enforce a unique wallet credit per payment in `wallet_transactions`.

## **7. Wallet and credit management**

### **7.1&#x20;**`wallets`

Every organization gets one wallet.

| Column                     | Type                      | Description     |
| -------------------------- | ------------------------- | --------------- |
| id                         | BIGINT UNSIGNED PK        | Wallet ID       |
| organization_id            | BIGINT UNSIGNED FK UNIQUE | Organization    |
| balance_credits            | BIGINT UNSIGNED           | Current balance |
| lifetime_credits_purchased | BIGINT UNSIGNED           | Total purchased |
| lifetime_credits_used      | BIGINT UNSIGNED           | Total consumed  |
| created_at                 | TIMESTAMP                 | Creation        |
| updated_at                 | TIMESTAMP                 | Modification    |

### **7.2&#x20;**`wallet_transactions`

This stores every credit and debit operation.

| Column          | Type                     | Description                          |
| --------------- | ------------------------ | ------------------------------------ |
| id              | BIGINT UNSIGNED PK       | Transaction ID                       |
| wallet_id       | BIGINT UNSIGNED FK       | Wallet                               |
| organization_id | BIGINT UNSIGNED FK       | Organization                         |
| payment_id      | BIGINT UNSIGNED FK NULL  | Related payment                      |
| call_id         | BIGINT UNSIGNED FK NULL  | Related call                         |
| type            | VARCHAR(30)              | credit / debit / refund / adjustment |
| credits_delta   | BIGINT                   | Positive or negative credits         |
| balance_before  | BIGINT UNSIGNED          | Previous balance                     |
| balance_after   | BIGINT UNSIGNED          | New balance                          |
| idempotency_key | VARCHAR(255) NULL UNIQUE | Duplicate prevention                 |
| description     | TEXT NULL                | Transaction description              |
| created_by      | BIGINT UNSIGNED FK NULL  | Admin or user                        |
| created_at      | TIMESTAMP                | Creation                             |

Additional unique indexes:

```
UNIQUE(payment_id)
UNIQUE(call_id)
```

Both nullable unique columns allow unrelated transaction types, while preventing duplicate credits for the same payment or duplicate debits for the same call.

Example:

| Type             | Credits | Previous | New   |
| ---------------- | ------- | -------- | ----- |
| Package purchase | +1,000  | 0        | 1,000 |
| Call usage       | -20     | 1,000    | 980   |
| Call usage       | -15     | 980      | 965   |
| Admin adjustment | +100    | 965      | 1,065 |

**Important:** Never update the wallet balance without also inserting the corresponding wallet transaction. Perform both operations inside one database transaction with a wallet row lock.

## **8. Calls and finance module**

### **8.1&#x20;**`calls`

This is the central record for every simulated or recorded call.

One record represents one call attempt. Campaign retries create additional call records.

| Column              | Type                    | Description            |
| ------------------- | ----------------------- | ---------------------- |
| id                  | BIGINT UNSIGNED PK      | Call ID                |
| organization_id     | BIGINT UNSIGNED FK      | Organization           |
| agent_id            | BIGINT UNSIGNED FK      | AI agent               |
| campaign_id         | BIGINT UNSIGNED FK NULL | Campaign               |
| campaign_contact_id | BIGINT UNSIGNED FK NULL | Campaign contact       |
| attempt_number      | SMALLINT UNSIGNED       | Attempt number         |
| call_direction      | VARCHAR(20)             | inbound / outbound     |
| call_type           | VARCHAR(20)             | sip / web              |
| from_number         | VARCHAR(16)             | Source number          |
| to_number           | VARCHAR(16)             | Destination            |
| status              | VARCHAR(30)             | Call status            |
| duration_seconds    | INT UNSIGNED DEFAULT 0  | Call duration          |
| answered_at         | TIMESTAMP NULL          | Answer time            |
| started_at          | TIMESTAMP NULL          | Start time             |
| ended_at            | TIMESTAMP NULL          | End time               |
| provider            | VARCHAR(100) NULL       | Dialer provider        |
| provider_call_id    | VARCHAR(255) NULL       | External call ID       |
| metadata            | JSON NULL               | Additional information |
| created_at          | TIMESTAMP               | Creation               |
| updated_at          | TIMESTAMP               | Modification           |

Call statuses:

```
queued
dialing
in_progress
ended
declined
unanswered
failed
cancelled
```

Recommended indexes:

```
INDEX(organization_id, created_at)
INDEX(agent_id, created_at)
INDEX(campaign_id, status)
INDEX(status, created_at)
UNIQUE(campaign_contact_id, attempt_number)
```

The unique attempt constraint prevents the same campaign contact from receiving duplicate records for the same attempt number.

### **8.2&#x20;**`call_ledger_entries`

This table stores the financial details for each call.

| Column          | Type                      | Description          |
| --------------- | ------------------------- | -------------------- |
| id              | BIGINT UNSIGNED PK        | ID                   |
| call_id         | BIGINT UNSIGNED FK UNIQUE | Call                 |
| organization_id | BIGINT UNSIGNED FK        | Organization         |
| agent_id        | BIGINT UNSIGNED FK        | Agent                |
| currency        | CHAR(3)                   | INR / USD            |
| revenue_minor   | BIGINT UNSIGNED           | Revenue generated    |
| cost_minor      | BIGINT UNSIGNED           | Our operational cost |
| profit_minor    | BIGINT                    | Revenue minus cost   |
| credits_charged | BIGINT UNSIGNED           | Credits consumed     |
| created_at      | TIMESTAMP                 | Creation             |
| updated_at      | TIMESTAMP                 | Modification         |

Example:

| Call    | Revenue | Cost | Profit |
| ------- | ------- | ---- | ------ |
| CALL001 | ₹10     | ₹4   | ₹6     |
| CALL002 | ₹15     | ₹8   | ₹7     |
| CALL003 | ₹8      | ₹12  | -₹4    |

Calculation:

\\[ Profit = Revenue - Cost \\]

\\[ Margin = \frac{Profit}{Revenue}\times100 \\]

Use integer minor currency units for all stored financial values. Store the calculated profit when inserting the ledger record and validate it against revenue minus cost.

Indexes:

```
INDEX(organization_id, created_at)
INDEX(agent_id, created_at)
INDEX(created_at)
```

The organization-wise finance dashboard can be calculated by grouping these ledger records. You do not need a separate organization-finance table.

## **9. Campaign management module**

This is the most important module after payments because it involves queued jobs, retries, campaign states and concurrency.

### **9.1&#x20;**`campaigns`

Stores each outbound campaign created by an organization.

| Column                   | Type                        | Description                          |
| ------------------------ | --------------------------- | ------------------------------------ |
| id                       | BIGINT UNSIGNED PK          | Campaign ID                          |
| organization_id          | BIGINT UNSIGNED FK          | Organization                         |
| agent_id                 | BIGINT UNSIGNED FK          | Selected AI agent                    |
| outbound_phone_number_id | BIGINT UNSIGNED FK NULL     | Selected outbound number             |
| outbound_number_snapshot | VARCHAR(16)                 | Number used for campaign             |
| created_by               | BIGINT UNSIGNED FK NULL     | Created by                           |
| name                     | VARCHAR(255)                | Campaign name                        |
| description              | TEXT NULL                   | Campaign description                 |
| status                   | VARCHAR(30)                 | Campaign status                      |
| source_file_path         | VARCHAR(500) NULL           | Uploaded CSV/Excel path              |
| source_file_name         | VARCHAR(255) NULL           | Original filename                    |
| total_contacts           | INT UNSIGNED DEFAULT 0      | Imported contacts                    |
| max_attempts             | SMALLINT UNSIGNED DEFAULT 1 | Maximum attempts per contact         |
| retry_delay_seconds      | INT UNSIGNED DEFAULT 60     | Retry delay                          |
| scheduled_at             | TIMESTAMP NULL              | Scheduled start                      |
| started_at               | TIMESTAMP NULL              | Actual start                         |
| paused_at                | TIMESTAMP NULL              | Pause time                           |
| stopped_at               | TIMESTAMP NULL              | Stop time                            |
| completed_at             | TIMESTAMP NULL              | Completion                           |
| import_summary           | JSON NULL                   | Import results and validation errors |
| created_at               | TIMESTAMP                   | Creation                             |
| updated_at               | TIMESTAMP                   | Modification                         |
| deleted_at               | TIMESTAMP NULL              | Soft delete                          |

Campaign statuses:

```
draft
queued
running
paused
stopped
completed
failed
```

Indexes:

```
INDEX(organization_id, status)
INDEX(agent_id, status)
INDEX(organization_id, created_at)
INDEX(scheduled_at)
```

### **9.2&#x20;**`campaign_contacts`

Stores all contacts uploaded into a campaign.

| Column                 | Type                        | Description         |
| ---------------------- | --------------------------- | ------------------- |
| id                     | BIGINT UNSIGNED PK          | Contact ID          |
| campaign_id            | BIGINT UNSIGNED FK          | Campaign            |
| organization_id        | BIGINT UNSIGNED FK          | Organization        |
| phone_e164             | VARCHAR(16)                 | Contact phone       |
| name                   | VARCHAR(255) NULL           | Contact name        |
| context                | TEXT NULL                   | Calling context     |
| custom_data            | JSON NULL                   | Custom CSV columns  |
| status                 | VARCHAR(30)                 | Contact status      |
| attempts_count         | SMALLINT UNSIGNED DEFAULT 0 | Number of attempts  |
| duration_seconds_total | INT UNSIGNED DEFAULT 0      | Total call duration |
| last_attempt_at        | TIMESTAMP NULL              | Last attempt        |
| completed_at           | TIMESTAMP NULL              | Completion          |
| failure_reason         | TEXT NULL                   | Failure information |
| created_at             | TIMESTAMP                   | Creation            |
| updated_at             | TIMESTAMP                   | Modification        |

Contact statuses:

```
pending
dialing
in_progress
ended
declined
unanswered
failed
cancelled
```

Important indexes:

```
UNIQUE(campaign_id, phone_e164)

INDEX(campaign_id, status)

INDEX(organization_id, phone_e164)
```

Example `custom_data`:

```
{
  "city": "Ahmedabad",
  "property_type": "Residential",
  "budget": "5000000",
  "source": "Facebook"
}
```

The standard fields are stored in dedicated columns, while additional CSV columns go into JSON.

**Important:** Validate E.164 numbers and remove duplicate numbers within the imported campaign before creating contact records.

### **9.3&#x20;**`agent_campaign_locks`

This table enforces the rule that one agent cannot participate in multiple active campaigns.

| Column          | Type                      | Description     |
| --------------- | ------------------------- | --------------- |
| agent_id        | BIGINT UNSIGNED PK, FK    | Agent           |
| campaign_id     | BIGINT UNSIGNED FK UNIQUE | Active campaign |
| organization_id | BIGINT UNSIGNED FK        | Organization    |
| locked_at       | TIMESTAMP                 | Lock creation   |

How it works:

- Campaign starts: insert agent lock.
- Campaign pauses: keep the lock.
- Campaign resumes: reuse the lock.
- Campaign completes or stops: release the lock.
- A second campaign cannot acquire an already occupied agent lock.

### **9.4&#x20;**`active_campaign_numbers`

Prevents the same phone number from appearing in multiple active campaigns of one organization.

| Column              | Type               | Description           |
| ------------------- | ------------------ | --------------------- |
| id                  | BIGINT UNSIGNED PK | ID                    |
| organization_id     | BIGINT UNSIGNED FK | Organization          |
| campaign_id         | BIGINT UNSIGNED FK | Campaign              |
| campaign_contact_id | BIGINT UNSIGNED FK | Contact               |
| phone_e164          | VARCHAR(16)        | Reserved phone number |
| created_at          | TIMESTAMP          | Reservation time      |

Critical constraint:

```
UNIQUE(organization_id, phone_e164)

INDEX(campaign_id)
```

When a campaign becomes active, reserve its contact numbers in a database transaction. Keep reservations during pauses, and release them when the campaign reaches a terminal status.

This also protects against simultaneous campaign-start requests.

### **9.5&#x20;**`organization_call_slots`

Manages the maximum simultaneous calls per organization.

For example, if an organization has a concurrency limit of 3, create three available slots.

| Column           | Type                           | Description      |
| ---------------- | ------------------------------ | ---------------- |
| id               | BIGINT UNSIGNED PK             | Slot ID          |
| organization_id  | BIGINT UNSIGNED FK             | Organization     |
| slot_number      | SMALLINT UNSIGNED              | Slot number      |
| active_call_id   | BIGINT UNSIGNED FK NULL UNIQUE | Current call     |
| acquired_at      | TIMESTAMP NULL                 | Lock time        |
| lease_expires_at | TIMESTAMP NULL                 | Lease expiration |
| created_at       | TIMESTAMP                      | Creation         |
| updated_at       | TIMESTAMP                      | Modification     |

Constraint:

```
UNIQUE(organization_id, slot_number)
```

Example:

**Organization: ABC Technologies**

Concurrency limit

**3 calls**

Slot 1

Occupied

Slot 2

Occupied

Slot 3

Occupied

Another queued contact must wait until a slot becomes available.

A worker should acquire a slot using a database transaction and row locking. Release it when the call finishes. Expired leases must be recoverable so a crashed worker doesn't permanently consume a slot.

**Do not rely only on checking the number of running calls.** Two workers could check at the same time and both exceed the limit.

## **10. Audit log and notifications**

### **10.1&#x20;**`audit_logs`

Tracks important admin activities.

| Column         | Type                    | Description      |
| -------------- | ----------------------- | ---------------- |
| id             | BIGINT UNSIGNED PK      | ID               |
| user_id        | BIGINT UNSIGNED FK NULL | Admin user       |
| action         | VARCHAR(100)            | Action performed |
| auditable_type | VARCHAR(255) NULL       | Model type       |
| auditable_id   | BIGINT UNSIGNED NULL    | Model ID         |
| old_values     | JSON NULL               | Previous values  |
| new_values     | JSON NULL               | Updated values   |
| ip_address     | VARCHAR(45) NULL        | IP address       |
| user_agent     | TEXT NULL               | Browser          |
| created_at     | TIMESTAMP               | Activity time    |

Indexes:

```
INDEX(user_id, created_at)
INDEX(auditable_type, auditable_id)
INDEX(action, created_at)
```

Examples:

- Admin created an organization.
- Finance changed package pricing.
- Admin deactivated an agent.
- Super Admin changed an organization's concurrency limit.

### **10.2&#x20;**`notifications`

Laravel database notification table.

| Column          | Type            | Description          |
| --------------- | --------------- | -------------------- |
| id              | UUID PK         | Notification ID      |
| type            | VARCHAR(255)    | Notification class   |
| notifiable_type | VARCHAR(255)    | Model type           |
| notifiable_id   | BIGINT UNSIGNED | User ID              |
| data            | TEXT            | Notification payload |
| read_at         | TIMESTAMP NULL  | Read time            |
| created_at      | TIMESTAMP       | Creation             |
| updated_at      | TIMESTAMP       | Modification         |

Use this for notifications such as payment success, campaign completion and important administrative alerts.

## **11. Complete database relationships**

This is how the main tables connect to each other.

\#chatgpt-mermaid-\_r_2qq\_{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;fill:rgb(237, 237, 237);}@keyframes edge-animation-frame{from{stroke-dashoffset:0;}}@keyframes dash{to{stroke-dashoffset:0;}}#chatgpt-mermaid-\_r_2qq\_ .edge-animation-slow{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 50s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_2qq\_ .edge-animation-fast{stroke-dasharray:9,5!important;stroke-dashoffset:900;animation:dash 20s linear infinite;stroke-linecap:round;}#chatgpt-mermaid-\_r_2qq\_ .error-icon{fill:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_2qq\_ .error-text{fill:rgb(237, 237, 237);stroke:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_2qq\_ .edge-thickness-normal{stroke-width:1px;}#chatgpt-mermaid-\_r_2qq\_ .edge-thickness-thick{stroke-width:3.5px;}#chatgpt-mermaid-\_r_2qq\_ .edge-pattern-solid{stroke-dasharray:0;}#chatgpt-mermaid-\_r_2qq\_ .edge-thickness-invisible{stroke-width:0;fill:none;}#chatgpt-mermaid-\_r_2qq\_ .edge-pattern-dashed{stroke-dasharray:3;}#chatgpt-mermaid-\_r_2qq\_ .edge-pattern-dotted{stroke-dasharray:2;}#chatgpt-mermaid-\_r_2qq\_ .marker{fill:rgb(175, 175, 175);stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_2qq\_ .marker.cross{stroke:rgb(175, 175, 175);}#chatgpt-mermaid-\_r_2qq\_ svg{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";font-size:16px;}#chatgpt-mermaid-\_r_2qq\_ p{margin:0;}#chatgpt-mermaid-\_r_2qq\_ .entityBox{fill:rgb(19, 33, 54);stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_2qq\_ .relationshipLabelBox{fill:rgb(48, 48, 48);opacity:0.7;background-color:rgb(48, 48, 48);}#chatgpt-mermaid-\_r_2qq\_ .relationshipLabelBox rect{opacity:0.5;}#chatgpt-mermaid-\_r_2qq\_ .labelBkg{background-color:rgba(48, 48, 48, 0.5);}#chatgpt-mermaid-\_r_2qq\_ .edgeLabel{background-color:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_2qq\_ .edgeLabel .label rect{fill:rgb(14, 14, 14);}#chatgpt-mermaid-\_r_2qq\_ .edgeLabel .label text{fill:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_2qq\_ .edgeLabel .label{fill:rgb(31, 78, 148);font-size:14px;}#chatgpt-mermaid-\_r_2qq\_ .label{font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";color:rgb(237, 237, 237);}#chatgpt-mermaid-\_r_2qq\_ .edge-pattern-dashed{stroke-dasharray:8,8;}#chatgpt-mermaid-\_r_2qq\_ .node rect,#chatgpt-mermaid-\_r_2qq\_ .node circle,#chatgpt-mermaid-\_r_2qq\_ .node ellipse,#chatgpt-mermaid-\_r_2qq\_ .node polygon{fill:rgb(19, 33, 54);stroke:rgb(31, 78, 148);stroke-width:1px;}#chatgpt-mermaid-\_r_2qq\_ .relationshipLine{stroke:rgb(175, 175, 175);stroke-width:1px;fill:none;}#chatgpt-mermaid-\_r_2qq\_ .marker{fill:none!important;stroke:rgb(175, 175, 175)!important;stroke-width:1;}#chatgpt-mermaid-\_r_2qq\_ [data-look=neo].labelBkg{background-color:rgba(48, 48, 48, 0.5);}#chatgpt-mermaid-\_r_2qq\_ .node .neo-node{stroke:rgb(31, 78, 148);}#chatgpt-mermaid-\_r_2qq\_ [data-look="neo"].node rect,#chatgpt-mermaid-\_r_2qq\_ [data-look="neo"].cluster rect,#chatgpt-mermaid-\_r_2qq\_ [data-look="neo"].node polygon{stroke:url(#chatgpt-mermaid-\_r_2qq\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_2qq\_ [data-look="neo"].swimlane.cluster rect{filter:none;}#chatgpt-mermaid-\_r_2qq\_ [data-look="neo"].node path{stroke:url(#chatgpt-mermaid-\_r_2qq\_-gradient);stroke-width:1px;}#chatgpt-mermaid-\_r_2qq\_ [data-look="neo"].node .outer-path{filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_2qq\_ [data-look="neo"].node .neo-line path{stroke:rgb(31, 78, 148);filter:none;}#chatgpt-mermaid-\_r_2qq\_ [data-look="neo"].node circle{stroke:url(#chatgpt-mermaid-\_r_2qq\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_2qq\_ [data-look="neo"].node circle .state-start{fill:#000000;}#chatgpt-mermaid-\_r_2qq\_ [data-look="neo"].icon-shape .icon{fill:url(#chatgpt-mermaid-\_r_2qq\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_2qq\_ [data-look="neo"].icon-shape .icon-neo path{stroke:url(#chatgpt-mermaid-\_r_2qq\_-gradient);filter:drop-shadow( 1px 2px 2px rgba(185,185,185,1));}#chatgpt-mermaid-\_r_2qq\_ :root{--mermaid-font-family:-apple-system-body,ui-sans-serif,-apple-system,system-ui,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif,"Segoe UI Emoji","Segoe UI Symbol";}usersorganization_usersorganizationsagentsorganization_phone_numberscampaignswalletspaymentscallspackageswebhook_eventswallet_transactionscampaign_contactsactive_campaign_numbersagent_campaign_lockscall_ledger_entriesbelongs_tohasownsownscreateshasmakesmakesassignedhandlespurchasedreceivescreditsrecordscontainsgeneratesreserveslocksgeneratesconsumesearns

The important relationships are:

| Parent            | Child               | Relationship |
| ----------------- | ------------------- | ------------ |
| organizations     | agents              | One-to-many  |
| organizations     | campaigns           | One-to-many  |
| organizations     | wallets             | One-to-one   |
| organizations     | payments            | One-to-many  |
| organizations     | calls               | One-to-many  |
| organizations     | organization_users  | One-to-many  |
| agents            | calls               | One-to-many  |
| agents            | campaigns           | One-to-many  |
| campaigns         | campaign_contacts   | One-to-many  |
| campaign_contacts | calls               | One-to-many  |
| packages          | payments            | One-to-many  |
| payments          | webhook_events      | One-to-many  |
| wallets           | wallet_transactions | One-to-many  |
| calls             | call_ledger_entries | One-to-one   |

## **12. Important database rules**

These rules are more important than simply creating tables.

| Rule                                 | Database implementation                             |
| ------------------------------------ | --------------------------------------------------- |
| One wallet per organization          | UNIQUE organization_id                              |
| No duplicate payment credits         | UNIQUE wallet_transactions.payment_id               |
| No duplicate call debits             | UNIQUE wallet_transactions.call_id                  |
| No duplicate Stripe events           | UNIQUE provider + event_id                          |
| One ledger entry per call            | UNIQUE call_id                                      |
| No duplicate campaign contacts       | UNIQUE campaign_id + phone_e164                     |
| No duplicate active campaign numbers | UNIQUE organization_id + phone_e164 in reservations |
| One active campaign per agent        | PRIMARY KEY agent_id in lock table                  |
| Organization concurrency             | Unique organization slot numbers                    |
| Unique organization membership       | UNIQUE organization_id + user_id                    |
| Secure API authentication            | Sanctum token storage                               |

### **Financial integrity**

Never permanently delete:

- Payments.
- Wallet transactions.
- Call ledger entries.
- Call records.

When correcting a financial transaction, create a reversal or adjustment entry instead of modifying historical records.

### **Campaign integrity**

Use database transactions and `SELECT ... FOR UPDATE` when:

- Starting a campaign.
- Acquiring an agent lock.
- Reserving campaign numbers.
- Acquiring a call slot.
- Processing queued calls.

This prevents multiple Laravel queue workers from violating campaign restrictions.

## **13. Recommended indexes for performance**

You need at least 20,000 call ledger transactions in your seed data. Avoid fetching everything into PHP and filtering there.

These are the important composite indexes:

| Table               | Index                                                         |
| ------------------- | ------------------------------------------------------------- |
| organizations       | `(status, created_at)`                                        |
| organizations       | `(sms_enabled, call_transfer_enabled, caller_memory_enabled)` |
| agents              | `(organization_id, status)`                                   |
| agents              | `(organization_id, call_direction)`                           |
| agents              | `(organization_id, call_type)`                                |
| payments            | `(organization_id, status)`                                   |
| payments            | `(organization_id, created_at)`                               |
| wallet_transactions | `(organization_id, created_at)`                               |
| calls               | `(organization_id, created_at)`                               |
| calls               | `(agent_id, created_at)`                                      |
| calls               | `(campaign_id, status)`                                       |
| call_ledger_entries | `(organization_id, created_at)`                               |
| call_ledger_entries | `(agent_id, created_at)`                                      |
| campaigns           | `(organization_id, status)`                                   |
| campaigns           | `(agent_id, status)`                                          |
| campaign_contacts   | `(campaign_id, status)`                                       |
| campaign_contacts   | `(organization_id, phone_e164)`                               |
| audit_logs          | `(user_id, created_at)`                                       |

Also use eager loading in Eloquent to prevent N+1 queries.

## **14. Suggested Laravel migration structure**

Don't create one giant migration containing all 34 tables. Organize migrations by dependency.

```
database/
└── migrations/
    │
    ├── 0001_01_01_create_users_table.php
    ├── 0001_01_02_create_cache_table.php
    ├── 0001_01_03_create_jobs_table.php
    │
    ├── create_roles_and_permissions_tables.php
    ├── create_personal_access_tokens_table.php
    │
    ├── create_organizations_table.php
    ├── create_organization_users_table.php
    ├── create_organization_phone_numbers_table.php
    ├── create_agents_table.php
    │
    ├── create_packages_table.php
    ├── create_payment_gateway_settings_table.php
    ├── create_payments_table.php
    ├── create_webhook_events_table.php
    │
    ├── create_wallets_table.php
    ├── create_calls_table.php
    ├── create_wallet_transactions_table.php
    ├── create_call_ledger_entries_table.php
    │
    ├── create_campaigns_table.php
    ├── create_campaign_contacts_table.php
    ├── create_agent_campaign_locks_table.php
    ├── create_active_campaign_numbers_table.php
    ├── create_organization_call_slots_table.php
    │
    ├── create_audit_logs_table.php
    └── create_notifications_table.php
```

Keep the framework-provided migrations as generated by Laravel. The example names above are organizational suggestions; make sure migration timestamps and foreign-key dependencies are ordered correctly.

## **15. Recommended demo seed data**

For their assignment, your seeders should generate:

| Table                      | Suggested records |
| -------------------------- | ----------------- |
| users                      | 5–8               |
| roles                      | 5                 |
| permissions                | 25–30             |
| organizations              | 50                |
| organization_users         | 50–100            |
| organization_phone_numbers | 100               |
| agents                     | 200               |
| packages                   | 5                 |
| payments                   | 100               |
| wallets                    | 50                |
| wallet_transactions        | 1,000+            |
| calls                      | 20,000            |
| call_ledger_entries        | 20,000            |
| campaigns                  | 5–10              |
| campaign_contacts          | 500–1,000         |
| audit_logs                 | 100+              |

For 20,000 calls, make sure all ledger records have realistic revenue, cost and profit values. Include both profitable and loss-making calls so Finance filters can be demonstrated.

## **16. My final architectural recommendations**

There are a few design decisions I'd strongly recommend before asking Codex to generate migrations.

| Decision             | Recommendation                       |
| -------------------- | ------------------------------------ |
| Database             | MySQL 8                              |
| Primary keys         | BIGINT UNSIGNED                      |
| Currency             | Integer paise/cents                  |
| Extra configuration  | JSON columns                         |
| Soft deletes         | Organizations, agents, packages      |
| Financial records    | Immutable                            |
| Authentication       | Sanctum                              |
| Permissions          | Spatie Permission                    |
| Queue                | Laravel database queue initially     |
| Campaign concurrency | Database-backed locking              |
| Phone validation     | E.164 format                         |
| File storage         | Laravel Storage                      |
| Reporting            | SQL aggregation and pagination       |
| API                  | REST with Form Requests and Policies |

**One important distinction:** The above schema is designed for the assignment's simulated dialer. It does not require actual AI voice processing, telephony providers or SIP infrastructure.

**Suggested implementation order:** Laravel default migrations → Authentication/RBAC → Organizations → Agents → Packages/Payments → Wallet → Calls/Finance → Campaigns → Audit logs.

That order will minimize foreign-key dependency problems and let you test each business module independently.

For implementation, use this schema as the database blueprint and generate individual Laravel migrations, Eloquent models, relationships, factories and seeders from it.