import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';

const configuredBaseURL = process.env.PLAYWRIGHT_BASE_URL;
const port = Number(process.env.PLAYWRIGHT_PORT ?? (configuredBaseURL ? new URL(configuredBaseURL).port || 8001 : 8001));
const baseURL = configuredBaseURL ?? `http://localhost:${port}`;
const systemChromePath = '/usr/bin/google-chrome';
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ?? (existsSync(systemChromePath) ? systemChromePath : undefined);

export default defineConfig({
    testDir: './tests/e2e',
    fullyParallel: true,
    forbidOnly: Boolean(process.env.CI),
    retries: process.env.CI ? 1 : 0,
    reporter: 'list',
    use: {
        baseURL,
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
        launchOptions: executablePath ? { executablePath, args: ['--no-sandbox'] } : undefined,
    },
    projects: [
        { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1000 } } },
        { name: 'chromium-mobile', use: { ...devices['Pixel 7'] } },
    ],
    webServer: {
        command: `npm run build && php artisan serve --host=localhost --port=${port}`,
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
    },
});
