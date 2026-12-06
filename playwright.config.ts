import {defineConfig} from '@playwright/test';

/**
 * End-to-end tests drive the real production build in a phone-sized browser.
 * Locally you can point CHROME_PATH at an installed Chrome; CI installs Chromium.
 */
export default defineConfig({
	testDir: 'e2e',
	timeout: 120_000,
	fullyParallel: true,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['github'], ['list']] : 'list',
	use: {
		baseURL: 'http://localhost:4173',
		viewport: {width: 402, height: 874},
		deviceScaleFactor: 2,
		isMobile: true,
		hasTouch: true,
		permissions: ['clipboard-read', 'clipboard-write'],
		trace: 'retain-on-failure',
		launchOptions: process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {},
	},
	webServer: {
		command: 'npm run build && npm run preview -- --port 4173 --strictPort',
		url: 'http://localhost:4173',
		reuseExistingServer: !process.env.CI,
		timeout: 180_000,
	},
});
