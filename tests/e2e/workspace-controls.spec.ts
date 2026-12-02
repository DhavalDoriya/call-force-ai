import { expect, test, type Page, type Route } from '@playwright/test';

const organizationId = 'org-e2e-0001';
const agentId = 'agent-e2e-0001';
const campaignId = 'campaign-e2e-0001';

const organization = {
    id: organizationId,
    code: 'ORG-E2E-0001',
    slug: 'acme-example',
    name: 'Acme Example',
    email: 'admin@acme.example',
    phone: '+14155550100',
    status: 'active',
    features: { sms_enabled: true, call_transfer_enabled: false, caller_memory_enabled: true },
    currency: 'INR',
    max_concurrent_calls: 3,
    agents_count: 1,
};

const agent = {
    id: agentId,
    organization_id: organizationId,
    organization: { id: organizationId, name: organization.name },
    code: 'AG-E2E-0001',
    name: 'Test Voice Agent',
    phone_e164: '+14155550101',
    voice: { provider: 'demo', id: 'voice-e2e', name: 'Test Voice' },
    languages: ['en'],
    call_direction: 'outbound',
    call_type: 'web',
    status: 'active',
    caller_memory_enabled: false,
    call_transfer_enabled: false,
    transfer_phone_e164: null,
};

const campaign = {
    id: campaignId,
    organization_id: organizationId,
    organization: { id: organizationId, name: organization.name },
    agent: { id: agentId, name: agent.name },
    name: 'Polling test campaign',
    status: 'running',
    contact_count: 500,
    description: null,
    outbound_number: '+14155550100',
    import_summary: null,
};

const campaignContacts = [
    { id: 'contact-e2e-0001', phone_e164: '+14155550199', name: 'Live Test Contact', status: 'dialing', attempts: 1, duration_seconds: 0, last_failure_reason: null, last_attempt_at: '2026-12-02T12:00:00.000Z', completed_at: null },
    { id: 'contact-e2e-0002', phone_e164: '+14155552671', name: 'Jordan Turner', status: 'ended', attempts: 1, duration_seconds: 42, last_failure_reason: null, last_attempt_at: '2026-12-02T11:58:00.000Z', completed_at: '2026-12-02T11:58:42.000Z' },
    { id: 'contact-e2e-0003', phone_e164: '+14155552672', name: 'Avery Adler', status: 'pending', attempts: 0, duration_seconds: 0, last_failure_reason: null, last_attempt_at: null, completed_at: null },
];

function staffUser(role: 'super_admin' | 'finance' | 'support' = 'super_admin') {
    return { id: 'user-e2e-0001', name: 'UI Test User', email: 'ui@example.test', account_type: 'staff', status: 'active', role };
}

async function json(route: Route, body: unknown, status = 200): Promise<void> {
    await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

async function mockWorkspace(page: Page, role: 'super_admin' | 'finance' | 'support' = 'super_admin', currentUser = staffUser(role)): Promise<void> {
    await page.route('**/api/v1/**', async (route) => {
        const url = new URL(route.request().url());
        const path = url.pathname.replace('/api/v1', '');

        if (path === '/auth/me') {
            await json(route, { data: currentUser });
            return;
        }

        if (path === '/admin/two-factor') {
            await json(route, { data: { enabled: true, confirmed_at: '2026-12-02T00:00:00.000Z', setup_skipped: false } });
            return;
        }

        if (path === `/admin/organizations/${organizationId}/summary`) {
            await json(route, { data: { organization, agents: [agent], wallet: { balance_credits: 250, transactions: [] } } });
            return;
        }

        if (path === `/admin/organizations/${organizationId}/users`) {
            await json(route, { data: { members: [], invitations: [] } });
            return;
        }

        if (path === '/admin/organizations' || path === '/admin/organizations/') {
            const search = url.searchParams.get('search');
            if (search === 'none') {
                await json(route, { data: [], meta: { current_page: 1, last_page: 1, per_page: 10, total: 0 } });
                return;
            }
            if (search === 'fail') {
                await json(route, { message: 'Organization search failed.' }, 500);
                return;
            }
            if (search === 'slow') {
                await new Promise((resolve) => setTimeout(resolve, 700));
            }
            await json(route, { data: [organization], meta: { current_page: 1, last_page: 1, per_page: 10, total: 1 } });
            return;
        }

        if (path === '/admin/agents') {
            await json(route, { data: [agent], meta: { current_page: 1, last_page: 1, per_page: 10, total: 1 } });
            return;
        }

        if (path === '/admin/campaigns') {
            await json(route, { data: [campaign], meta: { current_page: 1, last_page: 1, per_page: 10, total: 1 } });
            return;
        }

        if (path === `/admin/campaigns/${campaignId}/progress`) {
            await json(route, { data: {
                total: 500,
                by_status: { pending: 497, dialing: 1, in_progress: 0, ended: 2, declined: 0, unanswered: 0, failed: 0, cancelled: 0 },
                active_contacts: [{ id: 'contact-e2e-0001', phone_e164: '+14155550199', name: 'Live Test Contact', status: 'dialing', attempts: 1, last_attempt_at: '2026-12-02T12:00:00.000Z' }],
                recent_activity: [{ id: 'call-e2e-0001:started', type: 'dialing_started', occurred_at: '2026-12-02T12:00:00.000Z', contact_id: 'contact-e2e-0001', contact_name: 'Live Test Contact', phone_e164: '+14155550199', attempt: 1, outcome: null }],
            } });
            return;
        }

        if (path === `/admin/campaigns/${campaignId}/contacts`) {
            const search = url.searchParams.get('search')?.toLocaleLowerCase() ?? '';
            const status = url.searchParams.get('status') ?? '';
            const pageNumber = Number(url.searchParams.get('page') ?? 1);
            const perPage = Number(url.searchParams.get('per_page') ?? 10);
            const filtered = campaignContacts.filter((contact) => {
                const matchesSearch = !search || `${contact.name} ${contact.phone_e164}`.toLocaleLowerCase().includes(search);
                const matchesStatus = !status || contact.status === status;
                return matchesSearch && matchesStatus;
            });
            const start = (pageNumber - 1) * perPage;
            await json(route, { data: filtered.slice(start, start + perPage), meta: { current_page: pageNumber, last_page: Math.max(1, Math.ceil(filtered.length / perPage)), per_page: perPage, total: filtered.length } });
            return;
        }

        if (path === `/admin/campaigns/${campaignId}`) {
            await json(route, { data: campaign });
            return;
        }

        if (path.startsWith('/admin/organizations/') && path.endsWith('/summary')) {
            await json(route, { message: 'Organization not found.' }, 404);
            return;
        }

        if (path.endsWith('/users') && route.request().method() === 'GET') {
            await json(route, { data: { members: [], invitations: [] } });
            return;
        }

        if (path === '/admin/dashboard/finance-series') {
            await json(route, { data: [] });
            return;
        }

        await json(route, { data: [], meta: { current_page: 1, last_page: 1, per_page: 10, total: 0 } });
    });
}

test.describe('shared workspace controls', () => {
    test('organization details render summary, agents, and wallet without an error', async ({ page }) => {
        await mockWorkspace(page);
        await page.goto('/workspace/organizations');
        await page.getByRole('button', { name: `View ${organization.name}` }).click();

        await expect(page.getByRole('dialog', { name: organization.name })).toBeVisible();
        await expect(page.getByText('Agents: Test Voice Agent')).toBeVisible();
        await expect(page.getByText('Wallet balance: 250 credits · 0 recent transactions')).toBeVisible();
        await expect(page.getByText('Organization details are unavailable.')).toHaveCount(0);
    });

    test('native-style status select and date range filter update the organization query', async ({ page }) => {
        const organizationQueries: URL[] = [];
        await mockWorkspace(page);
        page.on('request', (request) => {
            const url = new URL(request.url());
            if (url.pathname === '/api/v1/admin/organizations') organizationQueries.push(url);
        });

        await page.goto('/workspace/organizations');
        const status = page.getByRole('combobox', { name: 'Status filter' });
        await status.click();
        await page.getByRole('option', { name: 'active', exact: true }).click();
        await expect(status).toContainText('active');

        await page.getByRole('button', { name: /Created date: Any date/ }).click();
        await page.getByRole('button', { name: 'Last 7 days' }).click();
        await page.getByRole('button', { name: 'Apply range' }).click();
        await expect.poll(() => organizationQueries.some((url) => url.searchParams.has('created_from') && url.searchParams.has('created_to'))).toBe(true);

        const filteredRequest = organizationQueries.find((url) => url.searchParams.has('created_from') && url.searchParams.has('created_to'));
        expect(filteredRequest?.searchParams.get('created_from')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(filteredRequest?.searchParams.get('created_to')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(filteredRequest?.searchParams.get('status')).toBe('active');
    });

    test('async organization select debounces search and handles empty, error, stale, and clear states', async ({ page }) => {
        const agentQueries: URL[] = [];
        await mockWorkspace(page);
        page.on('request', (request) => {
            const url = new URL(request.url());
            if (url.pathname === '/api/v1/admin/agents') agentQueries.push(url);
        });

        await page.goto('/workspace/agents');
        const organizationFilter = page.getByRole('combobox', { name: 'Organization filter' });
        await organizationFilter.click();
        const search = page.getByRole('searchbox', { name: 'Search options…' });
        await search.fill('none');
        await expect(page.getByText('No matching options.')).toBeVisible();
        await search.fill('fail');
        await expect(page.getByRole('alert')).toContainText('Organization search failed.');
        await search.fill('slow');
        await page.waitForRequest((request) => request.url().includes('search=slow'));
        await expect(page.getByText('Loading options…')).toBeVisible();
        await search.fill('Acme');
        await page.getByRole('option', { name: organization.name }).click();
        await expect.poll(() => agentQueries.some((url) => url.searchParams.get('organization_id') === organizationId)).toBe(true);
        await page.getByRole('button', { name: 'Clear selection' }).click();
        await expect(organizationFilter).toContainText('All organizations');
    });

    test('migrated date and status controls mount on finance, billing, activity, and audit pages', async ({ page }) => {
        await mockWorkspace(page);

        for (const [path, label] of [
            ['/workspace/finance', /Call date: Any date/],
            ['/workspace/payments', /Payment date: Any date/],
            ['/workspace/audit-log', /Audit date: Any date/],
        ] as const) {
            await page.goto(path);
            await expect(page.getByRole('button', { name: label })).toBeVisible();
        }

        await page.goto('/workspace/finance');
        const callStatus = page.getByRole('combobox', { name: 'Call status' });
        await callStatus.click();
        await page.getByRole('option', { name: 'ended', exact: true }).click();
        await expect(callStatus).toContainText('ended');

        await page.goto('/workspace/payments');
        const paymentStatus = page.getByRole('combobox', { name: 'Payment status filter' });
        await paymentStatus.click();
        await page.getByRole('option', { name: 'failed', exact: true }).click();
        await expect(paymentStatus).toContainText('failed');

        await page.goto('/workspace/campaigns');
        const campaignStatus = page.getByRole('combobox', { name: 'Campaign status' });
        await campaignStatus.click();
        await page.getByRole('option', { name: 'running', exact: true }).click();
        await expect(campaignStatus).toContainText('running');
    });

    test('organization edit form keeps the select popover usable inside a dialog', async ({ page }) => {
        await mockWorkspace(page);
        await page.goto('/workspace/organizations');
        await page.getByRole('button', { name: `Edit ${organization.name}` }).click();
        const dialog = page.getByRole('dialog', { name: 'Edit organization' });
        await expect(dialog).toBeVisible();
        const status = dialog.getByRole('combobox');
        await status.click();
        await page.getByRole('option', { name: 'suspended', exact: true }).click();
        await expect(status).toContainText('suspended');
    });

    test('single-select supports keyboard selection and Escape dismissal', async ({ page }) => {
        await mockWorkspace(page);
        await page.goto('/workspace/organizations');
        const status = page.getByRole('combobox', { name: 'Status filter' });
        await status.focus();
        await page.keyboard.press('Enter');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await expect(status).toContainText('active');

        await status.focus();
        await page.keyboard.press('Enter');
        await page.keyboard.press('Escape');
        await expect(page.getByRole('option')).toHaveCount(0);
    });

    test('searchable workspace organization picker updates organization-scoped pages', async ({ page }) => {
        const secondOrganizationId = 'org-e2e-0002';
        const currentUser = {
            ...staffUser('support'),
            account_type: 'organization',
            role: 'owner',
            organizations: [
                { id: organizationId, name: organization.name, role: 'owner' },
                { id: secondOrganizationId, name: 'Second Example', role: 'owner' },
            ],
        };
        const campaignQueries: URL[] = [];
        await mockWorkspace(page, 'support', currentUser);
        page.on('request', (request) => {
            const url = new URL(request.url());
            if (url.pathname === '/api/v1/organization/campaigns') campaignQueries.push(url);
        });

        await page.goto('/workspace/campaigns');
        const picker = page.getByRole('combobox', { name: 'Current organization' });
        await picker.click();
        await page.getByRole('searchbox', { name: 'Search options…' }).fill('Second');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await expect(picker).toContainText('Second Example');
        await expect.poll(() => campaignQueries.some((url) => url.searchParams.get('organization_id') === secondOrganizationId)).toBe(true);
    });

    test('required async select blocks an incomplete agent form', async ({ page }) => {
        await mockWorkspace(page, 'support');
        await page.goto('/workspace/agents');
        await page.getByRole('button', { name: 'Add agent' }).click();
        await page.getByLabel('Code', { exact: true }).fill('AG-REQUIRED');
        await page.getByLabel('Name', { exact: true }).fill('Required organization test');
        await page.getByRole('button', { name: 'Review changes' }).click();
        await expect(page.getByRole('dialog', { name: 'Confirm agent changes' })).toHaveCount(0);
        await expect(page.getByRole('combobox', { name: 'Agent organization' })).toBeVisible();
    });

    test('campaign details show the live caller, searchable contacts, and responsive dashboard layout', async ({ page }) => {
        const campaignDetailRequests: string[] = [];
        const progressRequests: string[] = [];
        const contactsRequests: string[] = [];
        await mockWorkspace(page);
        page.on('request', (request) => {
            const url = new URL(request.url());
            if (url.pathname === `/api/v1/admin/campaigns/${campaignId}`) campaignDetailRequests.push(url.pathname);
            if (url.pathname === `/api/v1/admin/campaigns/${campaignId}/progress`) progressRequests.push(url.pathname);
            if (url.pathname === `/api/v1/admin/campaigns/${campaignId}/contacts`) contactsRequests.push(url.href);
        });

        await page.goto('/workspace/campaigns');
        await page.getByRole('button', { name: `View ${campaign.name}` }).click();
        await expect(page).toHaveURL(new RegExp(`/workspace/campaigns/${campaignId}$`));
        const pageTitle = page.getByRole('heading', { name: campaign.name, level: 1 });
        await expect(pageTitle).toBeVisible();
        const contactsPanel = page.getByRole('region', { name: 'Campaign contacts' });
        const callerPanel = page.getByRole('region', { name: 'AI caller' });
        await expect(contactsPanel).toBeVisible();
        await expect(callerPanel).toBeVisible();
        await expect(contactsPanel.locator('.cf-campaign-stat')).toHaveCount(6);
        await expect(page.getByText('Dialing', { exact: true }).first()).toBeVisible();
        await expect(callerPanel.getByText('+14155550199')).toBeVisible();
        await expect(callerPanel.locator('.cf-campaign-active-call__name')).toHaveText('Live Test Contact');
        await expect(page.getByRole('progressbar', { name: '0.4% of contacts completed' })).toHaveAttribute('aria-valuenow', '0.4');
        await expect(page.locator('.cf-campaign-progress-block__footer')).toContainText('498 remaining');
        const activityTrigger = callerPanel.getByRole('button', { name: /Recent activity/ });
        await expect(activityTrigger).toContainText('1');
        await expect(page.getByRole('dialog', { name: 'Recent activity' })).toBeHidden();
        await activityTrigger.click();
        const activityDrawer = page.getByRole('dialog', { name: 'Recent activity' });
        await expect(activityDrawer).toBeVisible();
        await expect(activityDrawer.getByRole('log')).toContainText('Dialing started');
        await page.keyboard.press('Escape');
        await expect(activityDrawer).toBeHidden();
        await expect(contactsPanel.locator('tr.is-campaign-contact-active')).toContainText('Live Test Contact');
        await expect(callerPanel.locator('.cf-campaign-caller-stage')).toBeVisible();
        await page.getByRole('button', { name: `Stop campaign ${campaign.name}` }).click();
        await expect(page.getByRole('dialog', { name: 'Confirm stop' })).toBeVisible();
        await page.getByRole('button', { name: 'Cancel', exact: true }).click();
        if ((page.viewportSize()?.width ?? 1440) <= 760) {
            const contactsBox = await contactsPanel.boundingBox();
            const callerBox = await callerPanel.boundingBox();
            expect(contactsBox).not.toBeNull();
            expect(callerBox).not.toBeNull();
            expect(callerBox!.y).toBeGreaterThan(contactsBox!.y);
        } else {
            const contactsBox = await contactsPanel.boundingBox();
            const callerBox = await callerPanel.boundingBox();
            expect(contactsBox).not.toBeNull();
            expect(callerBox).not.toBeNull();
            expect(Math.abs(contactsBox!.y - callerBox!.y)).toBeLessThan(10);
        }

        await contactsPanel.getByRole('searchbox', { name: 'Search campaign contacts' }).fill('Jordan');
        await expect(contactsPanel.getByText('Jordan Turner')).toBeVisible();
        const contactStatus = contactsPanel.getByRole('button', { name: /Completed/ });
        await contactStatus.click();
        await expect(contactStatus).toHaveAttribute('aria-pressed', 'true');
        await expect(contactsPanel.getByText('Showing 1–1 of 1')).toBeVisible();
        await expect.poll(() => progressRequests.length, { timeout: 8_000 }).toBeGreaterThan(1);
        expect(contactsRequests.some((url) => url.includes('search=Jordan') && url.includes('status=ended'))).toBe(true);

        expect(campaignDetailRequests.length).toBeLessThanOrEqual(2);
        expect(contactsRequests.length).toBeGreaterThanOrEqual(3);
        expect(progressRequests.length).toBeLessThanOrEqual(8);
    });

    test('campaign details direct route and browser history return to the campaign list', async ({ page }) => {
        await mockWorkspace(page);
        await page.goto(`/workspace/campaigns/${campaignId}`);
        await expect(page.getByRole('heading', { name: campaign.name, level: 1 })).toBeVisible();
        await expect(page.getByRole('navigation', { name: 'Main navigation' })).toBeVisible();
        await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('button', { name: 'Campaigns' }).click();
        await expect(page).toHaveURL(/\/workspace\/campaigns$/);
        await expect(page.getByRole('button', { name: `View ${campaign.name}` })).toBeVisible();

        const campaignSearch = page.getByRole('textbox', { name: 'Search campaigns' });
        await campaignSearch.fill('Polling');
        const campaignFilter = page.getByRole('combobox', { name: 'Campaign status' });
        await campaignFilter.click();
        await page.getByRole('option', { name: 'running', exact: true }).click();
        await expect(campaignFilter).toContainText('running');

        await page.getByRole('button', { name: `View ${campaign.name}` }).click();
        await expect(page).toHaveURL(new RegExp(`/workspace/campaigns/${campaignId}$`));
        await page.goBack();
        await expect(page).toHaveURL(/\/workspace\/campaigns$/);
        await expect(page.getByRole('button', { name: `View ${campaign.name}` })).toBeVisible();
        await expect(campaignSearch).toHaveValue('Polling');
        await expect(campaignFilter).toContainText('running');
    });
});

test('live local smoke: authenticated organization summary opens successfully', async ({ page }) => {
    const liveBaseUrl = process.env.PLAYWRIGHT_LIVE_BASE_URL;
    test.skip(!liveBaseUrl, 'Set PLAYWRIGHT_LIVE_BASE_URL and seeded account credentials to run the live backend smoke test.');

    await page.goto(`${liveBaseUrl}/workspace/organizations`);
    await page.getByLabel('Email address').waitFor({ state: 'visible' });
    await page.getByLabel('Email address').fill(process.env.PLAYWRIGHT_LIVE_EMAIL ?? 'admin@example.test');
    await page.getByLabel('Password').fill(process.env.PLAYWRIGHT_LIVE_PASSWORD ?? 'password');
    await page.getByRole('button', { name: /sign in/i }).click();
    const skipTwoFactorSetup = page.getByRole('button', { name: 'Skip for now' });
    const nextStep = await Promise.race([
        skipTwoFactorSetup.waitFor({ state: 'visible' }).then(() => 'setup' as const),
        page.getByRole('heading', { name: 'Organizations' }).waitFor().then(() => 'workspace' as const),
    ]);
    if (nextStep === 'setup') {
        await skipTwoFactorSetup.click();
    }

    await expect(page.getByRole('heading', { name: 'Organizations' })).toBeVisible();
    const viewButton = page.getByRole('button', { name: /^View / }).first();
    await expect(viewButton).toBeVisible();
    await viewButton.click();
    await expect(page.getByText('Organization details are unavailable.')).toHaveCount(0);
    await expect(page.getByText(/Agents:/)).toBeVisible();
});
