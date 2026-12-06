import { expect, test, type Page } from '@playwright/test';

/**
 * The "What changed" page (changes/index.html, src/changes-main.ts, entries in src/data/changelog.ts): reached from the
 * home page and from a section's Credits page. No picture comparisons.
 */

function guard(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return errors;
}

async function checkPage(page: Page) {
  await page.waitForSelector('body[data-ready="1"]');
  await expect(page).toHaveTitle('What changed · Open Neuroanatomy Atlas');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('What changed');
  // newest month first
  await expect(page.locator('main h2')).toHaveText(['December 2026', 'November 2026']);
  // an entry: its day, its section linked, its kind and its pull request
  const ganglion = page.locator('li.change', { hasText: 'trigeminal ganglion of the default model' });
  await expect(ganglion.locator('time')).toHaveText('6 December 2026');
  await expect(ganglion.getByRole('link', { name: 'Skull base', exact: true })).toHaveAttribute('href', /skullbase\/$/);
  await expect(ganglion.locator('.tag')).toHaveText('Corrected');
  await expect(ganglion.getByRole('link', { name: 'pull request 66' })).toHaveAttribute('href', 'https://github.com/markuspolvivaara/dbs-target-atlas/pull/66');
  // the header leads home
  await expect(page.locator('header .brand')).toHaveAttribute('href', /\.\.\/|\/$/);
}

test('the "What changed" page opens from the home page and lists its entries by month', async ({ page }) => {
  const errors = guard(page);
  await page.goto('./');
  await page.waitForSelector('body[data-ready="1"]');
  await page.getByRole('link', { name: 'What changed' }).click();
  await expect(page).toHaveURL(/\/changes\/$/);
  await checkPage(page);
  expect(errors).toEqual([]);
});

test('every section\'s Credits page ends with a link to the "What changed" page', async ({ page }) => {
  const errors = guard(page);
  await page.goto('./ventricles/#/credits');
  await page.waitForSelector('body[data-ready="1"]');
  await expect(page.locator('.changes-link').filter({ visible: true })).toContainText('What was corrected or added on the site, and when');
  await page.locator('.changes-link').filter({ visible: true }).getByRole('link', { name: 'What changed' }).click();
  await expect(page).toHaveURL(/\/changes\/$/);
  await checkPage(page);
  expect(errors).toEqual([]);
});
