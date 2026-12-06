import {expect, test, type Page} from '@playwright/test';

/** Picks a country on the first-run screen. */
async function chooseCountry(page: Page, name = 'Croatia|Hrvatska') {
	await page.goto('/');
	await page.getByRole('radio', {name: new RegExp(name)}).click();
	await page.getByRole('button', {name: /Continue|Nastavi/}).click();
}

const submit = (page: Page, name: RegExp | string) => page.locator('form.form').getByRole('button', {name});

test.describe('first run', () => {
	test.use({locale: 'hr-HR'});

	test('pre-selects the country from the browser and switches to Croatian', async ({page}) => {
		await page.goto('/');
		await expect(page.locator('.country.on')).toContainText('Hrvatska');
		await page.getByRole('button', {name: 'Nastavi'}).click();
		await expect(page.getByText('Tko sudjeluje?')).toBeVisible();
	});

	test('remembers the choice on reload', async ({page}) => {
		await chooseCountry(page);
		await page.reload();
		await expect(page.locator('.picker')).toHaveCount(0);
	});
});

test.describe('splitting', () => {
	test.use({locale: 'en-US'});

	test('example trip settles 10 IOUs in 3 payments', async ({page}) => {
		await chooseCountry(page, 'United States');
		await page.getByText('Or try an example trip').click();
		await expect(page.getByTestId('total')).toHaveText('€718.30');
		await page.getByRole('tab', {name: /Balances/}).click();
		await expect(page.getByTestId('settle')).toContainText('10 IOUs → 3 payments');
	});

	test('adds people and an uneven split that must add up to 100%', async ({page}) => {
		await chooseCountry(page, 'Ireland');
		for (const n of ['Ana', 'Marko']) {
			await page.getByLabel('Person name').fill(n);
			await page.getByLabel('Person name').press('Enter');
		}
		await page.getByTestId('fab').click();
		await page.getByLabel('What for?').fill('Taxi');
		await page.getByLabel('Amount').fill('30');
		await page.getByRole('tab', {name: '%'}).click();
		await page.getByLabel('Ana percent').fill('70');
		await page.getByLabel('Marko percent').fill('20');
		await expect(submit(page, 'Add expense')).toBeDisabled();
		await expect(page.locator('.hint')).toHaveText('10% left');
		await page.getByLabel('Marko percent').fill('30');
		await submit(page, 'Add expense').click();
		await page.getByRole('tab', {name: /Balances/}).click();
		await expect(page.getByTestId('settle')).toContainText('Marko→AAna€9.00');
	});

	test('edits an expense and marks a payment as paid', async ({page}) => {
		await chooseCountry(page);
		await page.getByText(/example trip|primjer putovanja/).click();
		await page.getByRole('button', {name: 'Edit Pizza'}).click();
		await page.getByLabel(/Amount|Iznos/).fill('50');
		await submit(page, /Save changes|Spremi/).click();
		await expect(page.locator('.activity')).toContainText(/50[.,]00/);
		await page.getByRole('tab', {name: /Balances|Stanja/}).click();
		const before = await page.locator('.transfers li').count();
		await page.getByRole('button', {name: /^Mark /}).first().click();
		await expect(page.locator('.transfers li')).toHaveCount(before - 1);
	});

	test('handles a foreign-currency expense with a manual rate', async ({page}) => {
		await chooseCountry(page, 'Ireland');
		await page.getByText('Or try an example trip').click();
		await page.getByTestId('fab').click();
		await page.getByLabel('What for?').fill('Lángos');
		await page.getByLabel('Amount').fill('6000');
		await page.getByLabel('Currency').selectOption('HUF');
		await expect(submit(page, 'Add expense')).toBeDisabled();
		await page.getByLabel('Rate HUF').fill('400');
		await expect(page.locator('.rate-row')).toContainText('≈ €15.00');
		await submit(page, 'Add expense').click();
		await expect(page.getByTestId('total')).toHaveText('€733.30');
	});
});

test.describe('sharing and paying', () => {
	test.use({locale: 'en-IE'});

	test('the link carries the whole group to another phone', async ({page, context}) => {
		await chooseCountry(page, 'Ireland');
		await page.getByText('Or try an example trip').click();
		await page.getByTestId('open-share').click();
		await expect(page.locator('.qr svg')).toBeVisible();
		await page.getByTestId('share').click();
		const url = await page.evaluate(() => navigator.clipboard.readText());
		expect(url).toContain('#s=');

		const friend = await context.newPage();
		await friend.goto(url);
		await expect(friend.getByTestId('total')).toHaveText('€718.30');
	});

	test('pay buttons open PayPal with the amount and Revolut', async ({page}) => {
		await chooseCountry(page, 'Ireland');
		await page.getByText('Or try an example trip').click();
		await page.getByRole('tab', {name: /Balances/}).click();
		await page.getByRole('button', {name: /Edit person: Ana/}).click();
		await page.getByLabel('PayPal username').fill('ana.k');
		await page.getByLabel('Revolut username').fill('@anak');
		await page.getByRole('button', {name: 'Save changes'}).click();
		await page.locator('.transfers li').first().getByRole('button', {name: 'Pay'}).click();
		await expect(page.locator('.pay-link.paypal')).toHaveAttribute('href', 'https://paypal.me/ana.k/169.62EUR');
		await expect(page.locator('.pay-link.revolut')).toHaveAttribute('href', 'https://revolut.me/anak');
	});

	test('copies a chat-ready summary', async ({page}) => {
		await chooseCountry(page, 'Ireland');
		await page.getByText('Or try an example trip').click();
		await page.getByRole('tab', {name: /Balances/}).click();
		await page.getByTestId('copy-summary').click();
		const text = await page.evaluate(() => navigator.clipboard.readText());
		expect(text).toMatch(/^💸 Settle up \(SplitFree\)\nIvana → Ana: €169\.62/);
	});
});

test('scans a real receipt photo on the device', async ({page}) => {
	await chooseCountry(page, 'Ireland');
	await page.getByText('Or try an example trip').click();
	await page.getByTestId('fab').click();
	await page.getByTestId('receipt-input').setInputFiles('e2e/fixtures/receipt-hr.jpg');
	await expect(page.getByRole('status')).toContainText('Found €37.00', {timeout: 90_000});
	await expect(page.getByLabel('Amount')).toHaveValue('37.00');
	await expect(page.getByLabel('What for?')).toHaveValue('KONOBA BURA');
});

test('shows a refresh banner when a newer version is deployed', async ({page}) => {
	// Pretend a new deploy went live while the app was open.
	await page.route('**/version.json*', (route) =>
		route.fulfill({json: {version: 'newer01', notes: {en: 'Scan receipts from your camera or your photo gallery.'}}}),
	);
	await chooseCountry(page, 'Ireland');
	await page.getByText('Or try an example trip').click();
	const banner = page.getByTestId('update-banner');
	await expect(banner).toBeVisible({timeout: 10_000});
	await expect(banner).toContainText('New version available');
	await expect(banner).toContainText('photo gallery');
	await banner.getByRole('button', {name: 'Later'}).click();
	await expect(banner).toHaveCount(0);
});

test('stays quiet when the running version is the latest', async ({page}) => {
	await chooseCountry(page, 'Ireland');
	await page.getByText('Or try an example trip').click();
	await page.waitForTimeout(5500);
	await expect(page.getByTestId('update-banner')).toHaveCount(0);
});

test.describe('starting over', () => {
	test.use({locale: 'en-IE'});

	test('new round clears expenses but keeps the people', async ({page}) => {
		await chooseCountry(page, 'Ireland');
		await page.getByText('Or try an example trip').click();
		await page.getByRole('button', {name: 'Settings'}).click();
		await page.getByRole('button', {name: /New round/}).click();
		await expect(page.getByRole('alertdialog')).toContainText('The people and group name stay');
		await page.getByRole('alertdialog').getByRole('button', {name: 'New round'}).click();
		await expect(page.getByTestId('undo-toast')).toContainText('New round started');
		await expect(page.getByTestId('total')).toHaveText('€0.00');
		await expect(page.locator('.summary-meta')).toContainText('4 people');
	});

	test('new group can be undone and reopened from recent groups', async ({page}) => {
		await chooseCountry(page, 'Ireland');
		await page.getByText('Or try an example trip').click();
		await page.getByRole('button', {name: 'Settings'}).click();
		await page.getByRole('button', {name: /New group/}).click();
		await page.getByRole('alertdialog').getByRole('button', {name: 'New group'}).click();
		await expect(page.getByText("Who's in?")).toBeVisible();

		// Undo brings everything back
		await page.getByTestId('undo-toast').getByRole('button', {name: 'Undo'}).click();
		await expect(page.getByTestId('total')).toHaveText('€718.30');

		// Reset again, let the toast go, then reopen it from Recent groups
		await page.getByRole('button', {name: 'Settings'}).click();
		await page.getByRole('button', {name: /New group/}).click();
		await page.getByRole('alertdialog').getByRole('button', {name: 'New group'}).click();
		await page.getByRole('button', {name: 'Settings'}).click();
		await page.locator('.recent-item', {hasText: 'Hvar weekend'}).first().click();
		await expect(page.getByTestId('total')).toHaveText('€718.30');
	});

	test('cancel leaves the group untouched', async ({page}) => {
		await chooseCountry(page, 'Ireland');
		await page.getByText('Or try an example trip').click();
		await page.getByRole('button', {name: 'Settings'}).click();
		await page.getByRole('button', {name: /New group/}).click();
		await page.getByRole('alertdialog').getByRole('button', {name: 'Cancel'}).click();
		await page.keyboard.press('Escape');
		await expect(page.getByTestId('total')).toHaveText('€718.30');
	});
});

test.describe('changing the group currency', () => {
	test.use({locale: 'en-IE'});

	test('switches EUR to USD with a preview, then undo', async ({page}) => {
		await chooseCountry(page, 'Ireland');
		await page.getByText('Or try an example trip').click();
		await page.getByRole('button', {name: 'Settings'}).click();
		await page.getByLabel('Group currency').selectOption('USD');
		const box = page.getByRole('alertdialog', {name: 'Change currency'});
		await expect(box.getByRole('button', {name: 'Switch to USD'})).toBeDisabled();
		await box.getByLabel('Rate USD per EUR').fill('1.08');
		await expect(box.getByRole('list', {name: 'Preview'})).toContainText('Ana');
		await expect(box.getByRole('list', {name: 'Preview'})).toContainText('→ +US$');
		await box.getByRole('button', {name: 'Switch to USD'}).click();

		await expect(page.getByTestId('total')).toHaveText(/^US\$775\.7\d$/);
		await expect(page.locator('.activity')).toContainText('€320.00');
		await page.getByTestId('undo-toast').getByRole('button', {name: 'Undo'}).click();
		await expect(page.getByTestId('total')).toHaveText('€718.30');
	});
});
