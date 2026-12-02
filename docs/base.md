Hi Dhaval,

Thank you for applying for the Full-Stack Developer (Laravel, React, React Native) role at Rockfort IT Services. You are on our shortlist for Round 1, a practical assignment. Candidates shortlisted from Round 1 will be invited to Round 2, an interview.

DEADLINE: submit by Thursday 3 December 2026.

Build the project below. We want to see your thinking skills, logical understanding and grasp of the concepts, not just a list of features. The better and more creative your solution, the better your chances of reaching the interview round.
- Backend: Laravel 11+ (PHP 8.4), MySQL or PostgreSQL.
- Frontend: React or Next.js with TypeScript.
- Payments: Stripe test mode (or Razorpay test mode).
- AI tools are allowed, but you must understand how your code and its logic work. In Round 2 we will ask you to explain it.
- Use fake data only. Do not copy code, designs, logos or text from any real product.

PROJECT: SUPER-ADMIN PANEL FOR AN AI CALLING PLATFORM (Call Force AI)
Businesses (organizations) own AI voice agents, buy credit packages, and every call creates a transaction with our cost and the revenue we charge. Build the panel our staff use.
Must have:
1. Admin login with roles (Super Admin, Finance, Support), permissions enforced on the API.
2. Dashboard: active/inactive organizations, active agents, calls this month, revenue, cost, profit, and a monthly revenue vs cost chart.
3. Organizations: server-side paginated table with search, status, date range and feature filters (SMS, call transfer, caller memory). Create, edit, activate/deactivate, soft delete, bulk actions, CSV export. Detail page with its agents, wallet balance and transactions.
4. Agents: table filtered by organization, status, inbound/outbound and call type (SIP or web). Create/edit: name, organization, phone number, voice, languages, call-transfer settings.
5. Packages: CRUD (price, credits given, status) and purchase history.
6. Payments: an organization buys a package through Stripe Checkout (test mode); a webhook credits the wallet. The same webhook delivered twice must not credit twice. Gateway keys stored encrypted, never shown in full.
7. Finance: per-call ledger (organization, agent, cost, revenue, profit/loss, date) with filters and CSV export; organization-wise totals with margin %, filterable to profit-only or loss-only.
8. Campaigns (outbound calling): an organization creates a campaign by choosing an agent and an outbound number and uploading a CSV/Excel contact list (phone in E.164 format, name, context, plus custom columns). Validate and de-duplicate numbers and cap the list size. A queued Laravel job dials the contacts with a per-organization concurrency limit, using a fake dialer that randomly answers, declines, fails or goes unanswered. Each contact has a status (pending, dialing, in progress, ended, declined, unanswered, failed, cancelled) with attempts and duration. Show live progress counts, allow pause, resume and stop, allow only one active campaign per agent, and block numbers already in another active campaign of the same organization. Campaign history with filters, and a CSV/Excel report per campaign.
9. Seeder: at least 50 organizations, 200 agents, 20,000 transactions and a few campaigns. Pages must stay fast (no N+1 queries, sensible indexes).
10. Feature tests for role permissions, webhook idempotency, finance totals and campaign pause/stop.
Bonus: audit log, admin 2FA, queued monthly finance email.

WHAT TO SUBMIT (reply to this message)
- One GitHub repository (public, or private with access for our reviewer), with commits made as you worked, not one final upload.
- README: setup in under 10 commands, test logins, and a short "Decisions" section (what you chose, what you skipped, and why).
- .env.example only; no real keys or passwords committed.
- Seeders that create all demo data.
- A 5-minute screen recording walking through the project.

Partial but working and well-explained beats complete but broken.

If you have any questions, feel free to ask by replying to this message.

Thanks,
Rockfort IT Services