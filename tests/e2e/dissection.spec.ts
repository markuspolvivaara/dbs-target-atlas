import { expect, test, type Page } from '@playwright/test';

/**
 * The skull base dissection page (milestone 1: the retrosigmoid approach). A step opens by its link on either side,
 * names itself and its side, and draws the model. No picture comparisons: the baselines are taken on the MacBook.
 */

/** Fail on any request that leaves the local server, and on any page or console error. */
function guard(page: Page) {
  const external: string[] = [];
  const errors: string[] = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (!['localhost', '127.0.0.1'].includes(u.hostname) && u.protocol !== 'data:' && u.protocol !== 'blob:') external.push(r.url()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return { external, errors };
}

async function settle(page: Page) {
  await page.waitForSelector('body[data-ready="1"]', { timeout: 30_000 });
  await page.waitForFunction(() => (window as unknown as { __atlas: { viewer: { isIdle(): boolean } } }).__atlas.viewer.isIdle(), null, { timeout: 30_000 });
  await page.waitForTimeout(400);
}

/** How many distinct colours the 3D view drew (a blank or failed canvas has one or two). */
async function canvasColours(page: Page): Promise<number> {
  return page.evaluate(() => {
    const src = document.querySelector('.viewer-host canvas') as HTMLCanvasElement;
    const c = document.createElement('canvas');
    c.width = 96; c.height = 64;
    const g = c.getContext('2d')!;
    g.drawImage(src, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const set = new Set<number>();
    for (let i = 0; i < d.length; i += 4) set.add(((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3));
    return set.size;
  });
}

const STEPS: [number, string][] = [[1, 'Height of the window'], [6, 'Views through the opening']];

for (const [n, title] of STEPS) for (const side of ['R', 'L'] as const) {
  test(`dissection: retrosigmoid step ${n} opens by its link on the ${side === 'R' ? 'right' : 'left'}, names its step and side, and draws`, async ({ page }) => {
    const g = guard(page);
    await page.goto('about:blank');
    await page.goto(`./dissection/#/atlas?a=retrosigmoid&st=${n}&h=${side}`);
    await settle(page);
    const card = page.locator('.panel .dx-step');
    await expect(card.locator('h2')).toHaveText(title);
    const sideName = side === 'R' ? 'right' : 'left';
    await expect(card.locator('.eyebrow')).toContainText(`Step ${n} of 6`);
    await expect(card.locator('.eyebrow')).toContainText(`${sideName} side`);
    // the side switch, always on the stage, says which side is shown
    await expect(page.locator(`.toolbar [data-hemi="${side}"]`)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator(`.toolbar [data-hemi="${side === 'R' ? 'L' : 'R'}"]`)).toHaveAttribute('aria-pressed', 'false');
    // the left has no craniotomy yet: one plain line says so
    await expect(card.locator('.dx-left')).toHaveCount(side === 'L' ? 1 : 0);
    await expect(page).toHaveTitle(new RegExp(`step ${n}, ${title} \\(${sideName}\\)`));
    // the link keeps the approach, the step and the side
    expect(page.url()).toMatch(new RegExp(`[?&]a=retrosigmoid&st=${n}&h=${side}\\b`));
    // the banner: a teaching tool, not for surgical planning
    await expect(page.locator('aside.disclaimer .disc-full')).toContainText('Not for surgical planning.');
    expect(await canvasColours(page)).toBeGreaterThan(40);
    expect(g.external).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

test('dissection: a Beta module: marked Beta in the header, last in the section menu under a Beta label, with Sources and Credits', async ({ page }) => {
  const g = guard(page);
  await page.goto('about:blank');
  await page.goto('./dissection/#/atlas?a=retrosigmoid&st=1&h=R');
  await settle(page);
  await expect(page.locator('.section-chip')).toContainText('Skull base dissection');
  await expect(page.locator('.section-chip .beta-mark')).toHaveText('Beta');
  await page.locator('.section-chip').click();
  const items = page.locator('.section-menu > a, .section-menu > .section-group');
  const texts = await items.allTextContents();
  // the Beta label, then the module, then the way home; the earlier versions' label before it
  expect(texts.slice(-3)).toEqual(['Beta', 'Skull base dissection', 'All sections (home)']);
  expect(texts.indexOf('Alternative versions')).toBeLessThan(texts.indexOf('Beta'));
  expect(texts.filter((t) => t === 'Skull base dissection')).toHaveLength(1);
  await expect(page.locator('.section-menu [aria-current="page"]')).toHaveText('Skull base dissection');
  await page.keyboard.press('Escape');
  // Sources: the references the steps cite; Credits: the skull base module's, linked
  await page.goto('./dissection/#/sources');
  await page.reload();
  await settle(page);
  await expect(page.locator('h1', { hasText: 'Sources' })).toBeVisible();
  await expect(page.locator('.refs li', { hasText: 'Immersive surgical anatomy of the retrosigmoid approach' })).toHaveCount(1);
  await page.goto('./dissection/#/credits');
  await expect(page.locator('h1', { hasText: 'Credits and licences' })).toBeVisible();
  await expect(page.locator('a', { hasText: 'Credits and licences' }).first()).toHaveAttribute('href', '../skullbase/#/credits');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});
