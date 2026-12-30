import { inflateSync } from 'node:zlib';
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
    // each side its own opening (milestone 4): no line says the left is uncut; before step 4 the opening is outlined
    await expect(card.locator('.dx-left')).toHaveCount(0);
    await expect(card.locator('dt', { hasText: /^To be removed$/ })).toHaveCount(n <= 3 ? 1 : 0);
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

// ---------------------------------------------------------------- milestone 2: at the table, history, print

const stepNow = (page: Page) => page.evaluate(() => (window as unknown as { __atlas: { state(): { step: number; hemi: string; table: boolean } } }).__atlas.state());

for (const side of ['R', 'L'] as const) {
  test(`dissection: the table display opens by its link on the ${side === 'R' ? 'right' : 'left'}: large text, big controls at the lower edge, the banner kept`, async ({ page }) => {
    const g = guard(page);
    await page.goto('about:blank');
    await page.goto(`./dissection/#/atlas?a=retrosigmoid&st=2&h=${side}&t=1`);
    await settle(page);
    await expect(page.locator('body')).toHaveAttribute('data-dxtable', '1');
    const text = page.locator('.dx-tbl-text');
    await expect(text.locator('h2')).toHaveText('Retromastoid soft tissues');
    await expect(text).toContainText(`Step 2 of 6 · ${side === 'R' ? 'right' : 'left'} side`);
    await expect(text.locator('h3', { hasText: 'Do' })).toBeVisible();
    await expect(text.locator('h3', { hasText: 'Limits' })).toBeVisible();
    // the read-through's panel, the legend and the site's header are out of the way; one button brings them back
    await expect(page.locator('.panel')).toBeHidden();
    await expect(page.locator('.legend-box')).toBeHidden();
    await expect(page.locator('header.top')).toBeHidden();
    await expect(page.locator('[data-table]')).toHaveText('Read through');
    // the banner: a teaching tool, not for surgical planning
    await expect(page.locator('aside.disclaimer')).toContainText('Not for surgical planning.');
    // Previous, the side and Next: at least 64 px tall, below the 3D view (not over its centre)
    const stage = (await page.locator('.stage').boundingBox())!;
    for (const sel of ['[data-step="prev"]', '[data-step="next"]', '.dx-tbl-side[data-hemi="R"]', '.dx-tbl-side[data-hemi="L"]']) {
      const b = (await page.locator(`.dx-tbl-bar ${sel}`).boundingBox())!;
      expect(b.height, sel).toBeGreaterThanOrEqual(64);
      expect(b.y, sel).toBeGreaterThanOrEqual(stage.y + stage.height - 1);
    }
    await expect(page.locator(`.dx-tbl-side[data-hemi="${side}"]`)).toHaveAttribute('aria-pressed', 'true');
    expect(await canvasColours(page)).toBeGreaterThan(40);
    expect(g.external).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

test('dissection: at the table, Next / Previous and the arrow keys move steps, and Back returns to the step before', async ({ page }) => {
  const g = guard(page);
  await page.goto('about:blank');
  await page.goto('./dissection/#/atlas?a=retrosigmoid&st=1&h=R&t=1');
  await settle(page);
  const title = page.locator('.dx-tbl-text h2');
  await page.locator('.dx-tbl-bar [data-step="next"]').click();
  await expect(title).toHaveText('Retromastoid soft tissues');
  await page.keyboard.press('ArrowRight');
  await expect(title).toHaveText('The transverse–sigmoid junction');
  // (the arrows move steps here, not the camera: the camera stays at the step's own view)
  expect((await stepNow(page)).step).toBe(3);
  await page.keyboard.press('ArrowLeft');
  await expect(title).toHaveText('Retromastoid soft tissues');
  await page.locator('.dx-tbl-bar [data-step="prev"]').click();
  await expect(title).toHaveText('Height of the window');
  expect(page.url()).toMatch(/[?&]st=1&h=R&t=1\b/);
  // Back: the steps in the order they were shown
  await page.goBack();
  await expect.poll(async () => (await stepNow(page)).step).toBe(2);
  await expect(title).toHaveText('Retromastoid soft tissues');
  await page.goBack();
  await expect.poll(async () => (await stepNow(page)).step).toBe(3);
  // a side chosen is an entry too
  await page.locator('.dx-tbl-bar .dx-tbl-side[data-hemi="L"]').click();
  await expect.poll(async () => (await stepNow(page)).hemi).toBe('L');
  await page.goBack();
  await expect.poll(async () => (await stepNow(page)).hemi).toBe('R');
  // and so is the display: leaving the table display, Back brings it back
  await page.locator('[data-table]').click();
  await expect(page.locator('body')).not.toHaveAttribute('data-dxtable', '1');
  await expect(page.locator('.panel .dx-step h2')).toHaveText('The transverse–sigmoid junction');
  await page.goBack();
  await expect.poll(async () => (await stepNow(page)).table).toBe(true);
  await expect(page.locator('body')).toHaveAttribute('data-dxtable', '1');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('dissection: a step or side chosen in the read-through is a history entry; another section’s side switch is still none', async ({ page }) => {
  const g = guard(page);
  await page.goto('about:blank');
  await page.goto('./skullbase/#/atlas?g=floor');
  await settle(page);
  const before = await page.evaluate(() => history.length);
  await page.keyboard.press('h');
  await page.keyboard.press('h');
  await expect.poll(() => page.evaluate(() => history.length)).toBe(before);
  await page.goto('./dissection/#/atlas?a=retrosigmoid&st=4&h=R');
  await page.reload();
  await settle(page);
  const start = await page.evaluate(() => history.length);
  await page.keyboard.press('h');
  await expect.poll(() => page.evaluate(() => history.length)).toBe(start + 1);
  await page.locator('.panel [data-step="next"]').click();
  await expect.poll(() => page.evaluate(() => history.length)).toBe(start + 2);
  await page.goBack();
  await expect.poll(async () => (await stepNow(page)).step).toBe(4);
  await page.goBack();
  await expect.poll(async () => (await stepNow(page)).hemi).toBe('R');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

for (const [w, h] of [[768, 1024], [1024, 768], [375, 812]] as const) {
  test(`dissection: the table display has no horizontal scroll at ${w}×${h}`, async ({ page }) => {
    const g = guard(page);
    await page.setViewportSize({ width: w, height: h });
    await page.goto('about:blank');
    await page.goto('./dissection/#/atlas?a=retrosigmoid&st=5&h=R&t=1');
    await settle(page);
    for (const st of [5, 6, 0]) {
      if (st !== 5) await page.goto(`./dissection/#/atlas?a=retrosigmoid${st ? `&st=${st}` : ''}&h=R&t=1`);
      await expect(page.locator('.dx-tbl-text h2')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `step ${st}`).toBeLessThanOrEqual(w);
      const bar = (await page.locator('.dx-tbl-bar').boundingBox())!;
      expect(bar.x + bar.width).toBeLessThanOrEqual(w + 0.5);
      expect(bar.y + bar.height).toBeLessThanOrEqual(h + 0.5);
    }
    expect(g.external).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

test('dissection: printed, the approach is one summary from the same data, without the 3D view', async ({ page }) => {
  const g = guard(page);
  await page.goto('about:blank');
  await page.goto('./dissection/#/atlas?a=retrosigmoid&h=R');
  await settle(page);
  await expect(page.locator('.dx-print')).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.viewer-host canvas')).toBeHidden();
  await expect(page.locator('.stage')).toBeHidden();
  await expect(page.locator('header.top')).toBeHidden();
  const pr = page.locator('.dx-print');
  await expect(pr).toBeVisible();
  await expect(pr.locator('h1')).toContainText('Retrosigmoid approach');
  await expect(pr.locator('.dx-pr-steps > li')).toHaveCount(6);
  await expect(pr.locator('.dx-pr-steps > li').nth(3)).toContainText('Bone removal to the two sinus margins');
  await expect(pr).not.toContainText('Lab rule');
  await expect(pr).toContainText('Rodriguez Rubio 2021');
  await expect(pr).toContainText('Teaching tool, not for surgical planning.');
  await page.emulateMedia({ media: 'screen' });
  await expect(pr).toBeHidden();
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('dissection: no "Lab rule" mark anywhere; a paper’s option shows under "Optional" in the read-through, at the table and in print', async ({ page }) => {
  const g = guard(page);
  await page.goto('about:blank');
  await page.goto('./dissection/#/atlas?a=retrosigmoid&st=2&h=R');
  await settle(page);
  const card = page.locator('.dx-step');
  await expect(card).not.toContainText('Lab rule');
  await expect(card.locator('dt', { hasText: /^Optional$/ })).toBeVisible();
  await expect(card).toContainText('obliquus capitis superior');
  await expect(card.locator('.dx-list a.src').first()).toBeVisible();
  await page.locator('[data-step="overview"]').first().click();
  await expect(page.locator('.dx-overview')).not.toContainText('Lab rule');
  await page.goto('./dissection/#/atlas?a=retrosigmoid&st=2&h=R&t=1');
  await settle(page);
  const tbl = page.locator('.dx-tbl-text');
  await expect(tbl.locator('h3', { hasText: /^Optional$/ })).toBeVisible();
  await expect(tbl).toContainText('obliquus capitis superior');
  await expect(tbl.locator('.dx-tbl-src').first()).toContainText('Rodriguez Rubio 2021');
  await expect(tbl).not.toContainText('Lab rule');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.dx-print')).toContainText('Optional:');
  await expect(page.locator('.dx-print')).toContainText('obliquus capitis superior');
  await page.emulateMedia({ media: 'screen' });
  await page.goto('./dissection/#/sources');
  await expect(page.locator('body')).not.toContainText('Lab rule');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// ---------------------------------------------------------------- milestone 3: the four approaches

const FIRST_LAST: [string, string, number, string, string][] = [
  ['clinoidectomy', 'Extradural anterior clinoidectomy', 6, 'The three attachments of the anterior clinoid', 'The clinoidal space'],
  ['kawase', 'Anterior petrosectomy (Kawase)', 6, 'Foramina of the middle fossa floor', 'Beyond the window (reference view only)'],
  ['retrosigmoid', 'Retrosigmoid approach', 6, 'Height of the window', 'Views through the opening'],
  ['farlateral', 'Far lateral approach', 7, 'The suboccipital triangle', 'Condylar extension (comparison only)'],
];

for (const [id, name, m, first, last] of FIRST_LAST) {
  test(`dissection: ${id}, its first and last step open by their links on both sides, read through and at the table`, async ({ page }) => {
    const g = guard(page);
    await page.goto('about:blank');
    for (const [n, title] of [[1, first], [m, last]] as [number, string][]) for (const side of ['R', 'L'] as const) {
      const sideName = side === 'R' ? 'right' : 'left';
      await page.goto(`./dissection/#/atlas?a=${id}&st=${n}&h=${side}`);
      await page.reload();
      await settle(page);
      const card = page.locator('.panel .dx-step');
      await expect(card.locator('h2')).toHaveText(title);
      await expect(card.locator('.eyebrow')).toContainText(`${name} · Step ${n} of ${m} · ${sideName} side`);
      await expect(page.locator(`.toolbar [data-hemi="${side}"]`)).toHaveAttribute('aria-pressed', 'true');
      // (the far lateral approach's step 1 is drawn on the craniocervical model: its line says so, on either side; the
      // left has its own opening, milestone 4, and no line about it)
      const ccj = id === 'farlateral' && n === 1;
      await expect(card.locator('.dx-left')).toHaveCount(0);
      await expect(card.locator('.dx-ccj')).toHaveCount(ccj ? 1 : 0);
      await expect(card.locator('dt', { hasText: /^Question$/ })).toHaveCount(0);
      await expect(card.locator('dt', { hasText: /^Endpoint$/ })).toHaveCount(n === m && id !== 'retrosigmoid' ? 1 : 0);
      await expect(page).toHaveTitle(new RegExp(`step ${n}, ${title.replace(/[()]/g, '\\$&')} \\(${sideName}\\)`));
      expect(await canvasColours(page)).toBeGreaterThan(40);
      // at the table: the same step, large text, the side shown
      await page.goto(`./dissection/#/atlas?a=${id}&st=${n}&h=${side}&t=1`);
      await page.reload();
      await settle(page);
      await expect(page.locator('body')).toHaveAttribute('data-dxtable', '1');
      const text = page.locator('.dx-tbl-text');
      await expect(text.locator('h2')).toHaveText(title);
      await expect(text).toContainText(`Step ${n} of ${m} · ${sideName} side`);
      await expect(page.locator(`.dx-tbl-side[data-hemi="${side}"]`)).toHaveAttribute('aria-pressed', 'true');
      await expect(text.locator('h3', { hasText: /^Endpoint$/ })).toHaveCount(n === m && id !== 'retrosigmoid' ? 1 : 0);
      expect(await canvasColours(page)).toBeGreaterThan(40);
    }
    expect(g.external).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

test('dissection: the entry page lists the four approaches by station; the supine ones have "Calvarium removed", the prone ones "Specimen" and "From inside"', async ({ page }) => {
  const g = guard(page);
  await page.goto('about:blank');
  await page.goto('./dissection/');
  await settle(page);
  const entry = page.locator('.panel .dx-entry');
  await expect(entry.locator('h2')).toHaveText('Approaches');
  await expect(entry.locator('.dx-station h3')).toHaveText(['Supine', 'Prone']);
  await expect(entry.locator('.dx-station').nth(0).locator('a')).toHaveText(['Extradural anterior clinoidectomy', 'Anterior petrosectomy (Kawase)']);
  await expect(entry.locator('.dx-station').nth(1).locator('a')).toHaveText(['Retrosigmoid approach', 'Far lateral approach']);
  await entry.locator('a', { hasText: 'Anterior petrosectomy (Kawase)' }).click();
  await expect(page.locator('.panel .dx-overview h2')).toHaveText('Anterior petrosectomy (Kawase)');
  expect(page.url()).toMatch(/[?&]a=kawase\b/);
  // (the supine approaches: one button, "Calvarium removed", in place of "Specimen" and "From above")
  await expect(page.locator('[data-calvarium]')).toBeVisible();
  await expect(page.locator('[data-calvarium] .long')).toHaveText('Calvarium removed');
  await expect(page.locator('[data-specimen]')).toBeHidden();
  await expect(page.locator('[data-camera="inside"]')).toBeHidden();
  await page.locator('[data-calvarium]').click();
  await expect.poll(async () => (await stepNow(page) as unknown as { calvarium: boolean }).calvarium).toBe(true);
  // back to the list, then a prone approach
  await page.locator('.dx-all a').click();
  await expect(page.locator('.panel .dx-entry')).toBeVisible();
  await page.locator('.panel .dx-entry a', { hasText: 'Far lateral approach' }).click();
  // (the prone approaches keep "Specimen" and "From inside")
  await expect(page.locator('[data-camera="inside"] .long')).toHaveText('From inside');
  await expect(page.locator('[data-specimen]')).toBeVisible();
  await expect(page.locator('[data-calvarium]')).toBeHidden();
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// ---------------------------------------------------------------- milestone 3: the calvarium removed (the supine approaches)

type Atlas = { viewer: { plan: { looks: Map<string, string>; camera: string } }; state(): { calvarium: boolean; specimen: boolean; cutAbove: number | null; step: number; hemi: string; table: boolean } };
const atlasNow = (page: Page) => page.evaluate(() => {
  const a = (window as unknown as { __atlas: Atlas }).__atlas;
  const looks = [...a.viewer.plan.looks].filter(([id, l]) => /^(br_|pf_)/.test(id) && l !== 'hidden').map(([id]) => id);
  return { ...a.state(), camera: a.viewer.plan.camera, brainShown: looks.length };
});

for (const approach of ['clinoidectomy', 'kawase'] as const) for (const side of ['R', 'L'] as const) {
  test(`dissection: ${approach} on the ${side === 'R' ? 'right' : 'left'}: a deep link opens with the calvarium removed (brain hidden, camera above), the button and Back return to the surgical view`, async ({ page }) => {
    const g = guard(page);
    await page.goto('about:blank');
    await page.goto(`./dissection/#/atlas?a=${approach}&st=3&h=${side}&cv=1`);
    await settle(page);
    const btn = page.locator('[data-calvarium]');
    await expect(btn.locator('.long')).toHaveText('Calvarium removed');
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-specimen]')).toBeHidden();
    await expect(page.locator('[data-camera="inside"]')).toBeHidden();
    let now = await atlasNow(page);
    expect([now.calvarium, now.cutAbove, now.camera, now.brainShown]).toEqual([true, 32, 'aim', 0]);
    expect(await canvasColours(page)).toBeGreaterThan(40);
    // a next step keeps the view; the link keeps it on a reload
    await page.locator('.dx-nav [data-step="next"]').click();
    await expect(page.locator('.panel .dx-step .eyebrow')).toContainText('Step 4 of 6');
    expect(page.url()).toMatch(/[?&]cv=1\b/);
    await page.reload();
    await settle(page);
    now = await atlasNow(page);
    expect([now.step, now.calvarium, now.brainShown]).toEqual([4, true, 0]);
    // the button returns to the surgical view (the brain back, the vault whole); a history entry
    await btn.click();
    await expect.poll(async () => (await atlasNow(page)).calvarium).toBe(false);
    await settle(page);
    now = await atlasNow(page);
    expect([now.cutAbove, now.camera === 'aim', now.brainShown > 0]).toEqual([null, false, true]);
    expect(page.url()).not.toMatch(/cv=1/);
    await expect(btn).toHaveAttribute('aria-pressed', 'false');
    await page.goBack();
    await expect.poll(async () => (await atlasNow(page)).calvarium).toBe(true);
    // at the table too: the button stays on the stage
    await page.locator('[data-table]').click();
    await expect(page.locator('body')).toHaveAttribute('data-dxtable', '1');
    await expect(btn).toBeVisible();
    await btn.click();
    await expect.poll(async () => (await atlasNow(page)).calvarium).toBe(false);
    await expect(page.locator('body')).toHaveAttribute('data-dxtable', '1');
    await btn.click();
    await expect.poll(async () => (await atlasNow(page)).calvarium).toBe(true);
    expect(g.external).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

test('dissection: a prone approach has no calvarium view (a link’s cv=1 is dropped); an old supine link with sp=1 is the calvarium removed', async ({ page }) => {
  const g = guard(page);
  await page.goto('about:blank');
  await page.goto('./dissection/#/atlas?a=retrosigmoid&st=3&h=R&cv=1');
  await settle(page);
  let now = await atlasNow(page);
  expect([now.calvarium, now.specimen]).toEqual([false, false]);
  await expect(page.locator('[data-calvarium]')).toBeHidden();
  await expect(page.locator('[data-specimen]')).toBeVisible();
  await page.goto('about:blank');
  await page.goto('./dissection/#/atlas?a=kawase&st=3&h=R&sp=1');
  await settle(page);
  now = await atlasNow(page);
  expect([now.calvarium, now.specimen, now.cutAbove]).toEqual([true, false, 32]);
  expect(g.errors).toEqual([]);
});

// ---------------------------------------------------------------- milestone 5: the craniocervical model

test('dissection: far lateral steps 1 and 2 draw the craniocervical model with the V3 segment drawn by rule; 2 to 3 and back, the side, the table and Back keep working', async ({ page }) => {
  const g = guard(page);
  const glbs: string[] = [];
  // (an asset's link may carry its version: ?v=…)
  page.on('request', (r) => { const f = new URL(r.url()).pathname.split('/').pop()!; if (f.endsWith('.glb')) glbs.push(f); });
  await page.goto('about:blank');
  for (const side of ['R', 'L'] as const) for (const n of [1, 2]) {
    await page.goto(`./dissection/#/atlas?a=farlateral&st=${n}&h=${side}`);
    await page.reload();
    await settle(page);
    const card = page.locator('.panel .dx-step');
    await expect(card.locator('.dx-ccj')).toHaveText(/another person’s CT: the Spine module’s craniocervical model/);
    await expect(card.locator('.dx-left')).toHaveCount(0);
    // the artery: drawn by rule and marked so, its course sourced, its width not to scale
    const drawn = card.locator('.dx-drawn[data-drawn="sp_ccj_vertebral_artery"]');
    await expect(drawn).toContainText('Drawn by rule, not segmented: its course is illustrative.');
    await expect(drawn).toContainText('not to scale');
    await expect(drawn.locator('a.src').first()).toHaveText('Payman 2022');
    await expect(card.locator('dt', { hasText: /^At risk$/ })).toHaveCount(1);
    // no vault and no brain on this model: no specimen display, no "From inside", no outline of bone to be removed
    await expect(page.locator('[data-specimen]')).toBeHidden();
    await expect(page.locator('[data-camera="inside"]')).toBeHidden();
    await expect(card.locator('dt', { hasText: /^To be removed$/ })).toHaveCount(0);
    await expect(card.locator('.dx-find-btn', { hasText: 'V3 segment of the vertebral artery (drawn by rule)' })).toBeVisible();
    expect(await canvasColours(page)).toBeGreaterThan(40);
  }
  expect(glbs).toContain('sp_ccj_vertebral_artery.glb');
  expect(glbs).toContain('sp_ccj_c1.glb');
  // a structure of the model picked from the Find list: its card
  await page.locator('.dx-find-btn', { hasText: 'V3 segment of the vertebral artery (drawn by rule)' }).click();
  await expect(page.locator('.dx-sel h2')).toHaveText('V3 segment of the vertebral artery (junction CT, drawn by rule)');
  expect(page.url()).toMatch(/[?&]sel=sp_ccj_vertebral_artery\b/);
  // step 2 to 3: the skull base model again, the selection of the other model dropped; Back returns to step 2
  await page.locator('.panel [data-step="next"]').click();
  await settle(page);
  await expect(page.locator('.panel .dx-step h2')).toHaveText('Extending the window to the foramen magnum');
  await expect(page.locator('.panel .dx-ccj')).toHaveCount(0);
  await expect(page.locator('[data-specimen]')).toBeVisible();
  expect(page.url()).toMatch(/[?&]st=3&h=L\b/);
  expect(await canvasColours(page)).toBeGreaterThan(40);
  await page.goBack();
  await settle(page);
  await expect(page.locator('.panel .dx-step h2')).toHaveText('The vertebral artery over C1');
  await expect(page.locator('.panel .dx-ccj')).toHaveCount(1);
  // the side switch on the model
  await page.locator('.toolbar [data-hemi="R"]').click();
  await settle(page);
  expect(page.url()).toMatch(/[?&]st=2&h=R\b/);
  expect(await canvasColours(page)).toBeGreaterThan(40);
  // at the table: the line about the other CT, Previous and Next across the change of model
  await page.goto('./dissection/#/atlas?a=farlateral&st=2&h=R&t=1');
  await page.reload();
  await settle(page);
  await expect(page.locator('.dx-tbl-text .dx-ccj')).toHaveCount(1);
  await page.locator('.dx-tbl-bar [data-step="next"]').click();
  await settle(page);
  await expect(page.locator('.dx-tbl-text h2')).toHaveText('Extending the window to the foramen magnum');
  await expect(page.locator('.dx-tbl-text .dx-ccj')).toHaveCount(0);
  await page.locator('.dx-tbl-bar [data-step="prev"]').click();
  await settle(page);
  await expect(page.locator('.dx-tbl-text h2')).toHaveText('The vertebral artery over C1');
  expect(await canvasColours(page)).toBeGreaterThan(40);
  // a link with the specimen display on a step of this model: no cut, the model drawn
  await page.goto('./dissection/#/atlas?a=farlateral&st=1&h=R&sp=1');
  await page.reload();
  await settle(page);
  expect(await canvasColours(page)).toBeGreaterThan(40);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('dissection: the bone in stages on both sides (milestone 4): each side loads its own pieces, outlines the next stage, and names the points it locates', async ({ page }) => {
  const g = guard(page);
  const glbs: string[] = [];
  page.on('request', (r) => { const f = new URL(r.url()).pathname.split('/').pop()!; if (f.endsWith('.glb')) glbs.push(f); });
  await page.goto('about:blank');
  // the clinoidectomy: each step outlines the stage the next one takes, with its own line
  const lines: [number, RegExp | null][] = [[1, /sphenoid ridge that step 2 drills/], [2, /roof that step 4 removes/], [3, /roof that step 4 removes/],
    [4, /clinoid process with the optic strut that step 5 removes/], [5, null]];
  for (const side of ['L', 'R'] as const) {
    glbs.length = 0;
    for (const [n, re] of lines) {
      await page.goto(`./dissection/#/atlas?a=clinoidectomy&st=${n}&h=${side}`);
      await page.reload();
      await settle(page);
      const card = page.locator('.panel .dx-step');
      if (re) await expect(card.locator('.dx-remove')).toContainText(re);
      else await expect(card.locator('dt', { hasText: /^To be removed$/ })).toHaveCount(0);
    }
    const own = `dx_clinoidectomy_${side.toLowerCase()}__`, other = `dx_clinoidectomy_${side === 'L' ? 'r' : 'l'}__`;
    for (const st of ['craniotomy', 'ridge', 'roof', 'clinoid', 'sphenoid_bone']) expect(glbs, `${side} ${st}`).toContain(`${own}${st}.glb`);
    expect(glbs.some((f) => f.startsWith(other)), side).toBe(false);
    // (the skull base module's own right pterional pieces are not drawn here)
    expect(glbs.some((f) => f.startsWith('sb_appr_pterional__')), side).toBe(false);
  }
  // a point this module locates: its card says how it was located
  await page.goto('./dissection/#/atlas?a=clinoidectomy&st=1&h=L');
  await page.reload();
  await settle(page);
  await page.locator('.dx-find-btn', { hasText: 'Optic strut' }).click();
  const sel = page.locator('.dx-sel');
  await expect(sel.locator('h2')).toHaveText('Optic strut');
  await expect(sel).toContainText('Located on this CT by rule');
  // the Kawase approach on the left: its own rhomboid drawn on the floor; the far lateral's condylar extension outlined only
  glbs.length = 0;
  await page.goto('./dissection/#/atlas?a=kawase&st=3&h=L');
  await page.reload();
  await settle(page);
  expect(glbs).toContain('dx_kawase_l__guide.glb');
  await page.goto('./dissection/#/atlas?a=farlateral&st=7&h=L');
  await page.reload();
  await settle(page);
  expect(glbs).toContain('dx_farlateral_l__condyle.glb');
  await expect(page.locator('.panel .dx-step .dx-find-btn', { hasText: 'Condylar extension (outline only)' })).toHaveCount(1);
  expect(await canvasColours(page)).toBeGreaterThan(40);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// ---------------------------------------------------------------- milestone 6, fix batch 1 (M6-REVIEW.txt)

/** What the viewer draws of this module's bone, against the plan, on the side shown; and whether two structures share
 * one 3D object (they may share a file: the viewer gives each its own object). */
const drawnVsPlan = (page: Page) => page.evaluate(() => {
  type Node = { visible: boolean; userData: { id: string }; material: { opacity: number } };
  const a = (window as unknown as { __atlas: { viewer: { plan: { looks: Map<string, string> }; items: Map<string, { meta: { id: string }; nodes: Record<string, Node | undefined> }> }; state(): { step: number; hemi: string } } }).__atlas;
  const v = a.viewer, h = a.state().hemi;
  const seen = new Map<Node, string>(), shared: string[] = [], wrong: string[] = [];
  for (const it of v.items.values()) for (const n of Object.values(it.nodes)) {
    if (!n) continue;
    if (seen.has(n)) shared.push(`${seen.get(n)} = ${it.meta.id}`); else seen.set(n, it.meta.id);
    if (n.userData.id !== it.meta.id) shared.push(`${it.meta.id} named ${n.userData.id}`);
  }
  for (const [id, look] of v.plan.looks) {
    if (!/^(dx_|sb_appr_)/.test(id)) continue;
    const n = v.items.get(id)?.nodes[h] ?? v.items.get(id)?.nodes.R;
    if (!n) continue;
    const got = !n.visible ? 'hidden' : n.material.opacity < 0.5 ? 'see-through' : 'solid';
    const want = look === 'hidden' ? 'hidden' : look === 'ghost' || look === 'context' ? 'see-through' : 'solid';
    if (got !== want) wrong.push(`${id}: planned ${look}, drawn ${got}`);
  }
  return { step: a.state().step, shared, wrong };
});

test('dissection: Previous and Next across a stage of bone draw what the plan says on both sides; no two structures share a 3D object (MOD-1)', async ({ page }) => {
  const g = guard(page);
  await page.goto('about:blank');
  for (const [start, moves] of [['a=clinoidectomy&st=1&h=R', ['next', 'prev', 'next']], ['a=kawase&st=5&h=L', ['prev', 'next']], ['a=retrosigmoid&st=4&h=L', ['prev', 'next']]] as [string, string[]][]) {
    await page.goto(`./dissection/#/atlas?${start}`);
    await page.reload();
    await settle(page);
    let now = await drawnVsPlan(page);
    expect([now.shared, now.wrong], start).toEqual([[], []]);
    for (const m of moves) {
      const step = now.step + (m === 'next' ? 1 : -1);
      await page.locator(`.panel .dx-nav [data-step="${m}"]`).click();
      await expect.poll(async () => (await stepNow(page)).step).toBe(step);
      await settle(page);
      now = await drawnVsPlan(page);
      expect([now.shared, now.wrong], `${start} ${m} to ${step}`).toEqual([[], []]);
    }
  }
  // the piece and its "bone removed" twin load one file: each is its own object, picked under its own name
  const own = await page.evaluate(() => {
    const v = (window as unknown as { __atlas: { viewer: { items: Map<string, { nodes: Record<string, { userData: { id: string } } | undefined> }> } } }).__atlas.viewer;
    const a = v.items.get('dx_retrosigmoid_l__craniotomy')?.nodes.L, b = v.items.get('dx_retrosigmoid_l__craniotomy__removed')?.nodes.L;
    return { both: !!a && !!b, same: a === b, names: [a?.userData.id, b?.userData.id] };
  });
  expect(own).toEqual({ both: true, same: false, names: ['dx_retrosigmoid_l__craniotomy', 'dx_retrosigmoid_l__craniotomy__removed'] });
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('dissection: a side’s own copy of a cut bone opens its card with how it is drawn, marked as this model’s bone; a piece as cut out by rule (MOD-2)', async ({ page }) => {
  const g = guard(page);
  await page.goto('about:blank');
  await page.goto('./dissection/#/atlas?a=retrosigmoid&st=4&h=L&sel=dx_retrosigmoid_l__occipital_bone');
  await settle(page);
  const card = page.locator('.dx-sel');
  await expect(card.locator('h2')).toHaveText('Occipital bone');
  // (the owner's wording: a copy is this model's bone, never "drawn by rule")
  await expect(card.locator('.schematic-note')).toHaveText('This model’s bone (this CT’s where the scan shows it, the fitted model’s elsewhere), divided into bones by the fitted model, with the bone this approach removes cut out of it.');
  await card.locator('.fold-btn', { hasText: 'How it is drawn' }).click();
  await expect(card).toContainText('the left retrosigmoid craniotomy removed');
  expect(page.url()).toMatch(/[?&]sel=dx_retrosigmoid_l__occipital_bone\b/);
  // a stage's piece drawn as bone removed, and the left Kawase rhomboid's outline (drawn by rule)
  for (const [hash, note] of [['a=retrosigmoid&st=4&h=L&sel=dx_retrosigmoid_l__craniotomy__removed', 'Cut out of this model’s bone by rule: its extent is illustrative.'],
    ['a=kawase&st=3&h=L&sel=dx_kawase_l__guide', 'Drawn by rule, not segmented: its course is illustrative.']]) {
    await page.goto(`./dissection/#/atlas?${hash}`);
    await page.reload();
    await settle(page);
    await expect(card.locator('.schematic-note'), hash).toHaveText(note);
  }
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

/** How many of the 3D view's pixels differ between two readings (the canvas keeps its picture). */
async function canvasPixels(page: Page): Promise<number[]> {
  return page.evaluate(async () => {
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
    const src = document.querySelector('.viewer-host canvas') as HTMLCanvasElement;
    const c = document.createElement('canvas');
    c.width = src.width; c.height = src.height;
    const g = c.getContext('2d')!;
    g.drawImage(src, 0, 0);
    return [...g.getImageData(0, 0, c.width, c.height).data];
  });
}
const changed = (a: number[], b: number[]) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) n++; return n; };

/** The "to be removed" outline (UI-1, MOD-5): one test per view, and one for the left Kawase steps' note. (One test that
 * loaded all of them, each twice, ran out of CI's 120 s, at a different place each time: pull request 97.) */
const UI1 = 'dissection: the "to be removed" outline shows in the step’s own view where the legend and the card say so; its eye hides the outline, not the bone (UI-1, MOD-5)';
const UI1_VIEWS: [string, string][] = [['a=clinoidectomy&st=2&h=R', 'dx_clinoidectomy_r__roof'], ['a=clinoidectomy&st=3&h=L', 'dx_clinoidectomy_l__roof'],
  ['a=clinoidectomy&st=4&h=R', 'dx_clinoidectomy_r__clinoid'], ['a=kawase&st=3&h=R', 'dx_kawase_r__rhomboid'], ['a=kawase&st=2&h=L&cv=1', 'dx_kawase_l__rhomboid']];

for (const [hash, piece] of UI1_VIEWS) {
  test(`${UI1}: ${hash}`, async ({ page }) => {
    const g = guard(page);
    await page.goto('about:blank');
    // the outline's pixels: the view with the outline, against the same view with it turned off by the legend's eye
    await page.goto(`./dissection/#/atlas?${hash}&lb=0`);
    await page.reload();
    await settle(page);
    const row = page.locator('.legend3d li', { hasText: 'To be removed' });
    await expect(row, hash).toHaveCount(1);
    await expect(page.locator('.panel .dx-remove'), hash).toContainText('outlined in this colour');
    const withOutline = await canvasPixels(page);
    await row.locator('button.eye').click();
    await expect.poll(async () => (await page.evaluate(() => (window as unknown as { __atlas: { state(): { hidden: string[] } } }).__atlas.state().hidden)), hash).toEqual(['dx_to_remove_outline']);
    await settle(page);
    const without = await canvasPixels(page);
    expect(changed(withOutline, without), hash).toBeGreaterThan(100);
    // the piece is still drawn: it is the bone of this step (the eye used to hide it, showing the bone as removed)
    const drawn = await page.evaluate((id) => {
      const v = (window as unknown as { __atlas: { viewer: { plan: { looks: Map<string, string> }; items: Map<string, { nodes: Record<string, { visible: boolean } | undefined> }> } } }).__atlas.viewer;
      const n = Object.values(v.items.get(id)?.nodes ?? {}).find(Boolean);
      return { look: v.plan.looks.get(id) ?? null, visible: n?.visible ?? null };
    }, piece);
    expect(drawn, hash).toEqual({ look: 'primary', visible: true });
    expect(page.url()).toMatch(/[?&]hid=dx_to_remove_outline\b/);
    await expect(row).toHaveClass(/off/);
    await row.locator('button.eye').click();
    await expect.poll(async () => (await page.evaluate(() => (window as unknown as { __atlas: { state(): { hidden: string[] } } }).__atlas.state().hidden))).toEqual([]);
    expect(g.external).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

test(`${UI1}: the left Kawase steps' note`, async ({ page }) => {
  const g = guard(page);
  await page.goto('about:blank');
  // the left Kawase steps: the rhomboid lies under the bone below the window in the step's own view; the note and the
  // legend say it shows with the calvarium removed
  await page.goto('./dissection/#/atlas?a=kawase&st=2&h=L');
  await page.reload();
  await settle(page);
  await expect(page.locator('.panel .dx-remove')).toContainText('it shows whole with Calvarium removed');
  await expect(page.locator('.legend3d li', { hasText: 'To be removed' })).toContainText('with Calvarium removed');
  // (with the calvarium removed already, neither says so: the verifiers' R3 on batch 1)
  await page.goto('./dissection/#/atlas?a=kawase&st=2&h=L&cv=1');
  await page.reload();
  await settle(page);
  await expect(page.locator('.panel .dx-remove')).toContainText('outlined in this colour');
  await expect(page.locator('.panel .dx-remove')).not.toContainText('Calvarium removed');
  await expect(page.locator('.legend3d li', { hasText: 'To be removed' })).not.toContainText('Calvarium removed');
  await page.goto('./dissection/#/atlas?a=kawase&st=2&h=R');
  await page.reload();
  await settle(page);
  await expect(page.locator('.panel .dx-remove')).not.toContainText('Calvarium removed');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('dissection: the keyboard: focus returns to Next, Previous, the side and Find after they redraw; the arrows change the step at the table after a click on the toolbar (MOD-4, UI-4, UI-5)', async ({ page }) => {
  const g = guard(page);
  const focused = () => page.evaluate(() => {
    const e = document.activeElement as HTMLElement;
    return e === document.body ? 'body' : `${e.closest('.dx-tbl-bar') ? 'bar' : e.closest('.panel') ? 'panel' : 'other'} ${e.getAttribute('data-step') ?? e.getAttribute('data-hemi') ?? e.getAttribute('data-find') ?? ''}`;
  });
  await page.goto('about:blank');
  await page.goto('./dissection/#/atlas?a=clinoidectomy&st=1&h=L');
  await settle(page);
  // a disabled Previous looks disabled
  const prev = page.locator('.panel .dx-nav [data-step="prev"]');
  await expect(prev).toBeDisabled();
  expect(Number(await prev.evaluate((b) => getComputedStyle(b).opacity))).toBeLessThan(0.7);
  await page.locator('.panel .dx-nav [data-step="next"]').focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await stepNow(page)).step).toBe(2);
  await expect.poll(focused).toBe('panel next');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await stepNow(page)).step).toBe(3);
  await expect.poll(focused).toBe('panel next');
  const find = page.locator('.panel .dx-find-btn').first();
  const findId = await find.getAttribute('data-find');
  await find.focus();
  await page.keyboard.press('Enter');
  await expect.poll(focused).toBe(`panel ${findId}`);
  // at the table: Next to the last step leaves the focus on Previous; the side keeps it
  await page.goto('./dissection/#/atlas?a=retrosigmoid&st=5&h=R&t=1');
  await page.reload();
  await settle(page);
  await page.locator('.dx-tbl-bar [data-step="next"]').focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await stepNow(page)).step).toBe(6);
  await expect.poll(focused).toBe('bar prev');
  await page.locator('.dx-tbl-bar [data-hemi="L"]').focus();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await stepNow(page)).hemi).toBe('L');
  await expect.poll(focused).toBe('bar L');
  // a click on "At the table" leaves the focus on the toolbar: the right arrow still moves to the next step
  await page.goto('./dissection/#/atlas?a=retrosigmoid&st=2&h=R');
  await page.reload();
  await settle(page);
  await page.locator('[data-table]').click();
  await expect(page.locator('body')).toHaveAttribute('data-dxtable', '1');
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await stepNow(page)).step).toBe(3);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(async () => (await stepNow(page)).step).toBe(2);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('dissection: S does nothing on the craniocervical steps and their links drop c=aim; "All approaches" draws what its link draws; an unknown approach opens the overview (MOD-8, MOD-6, MOD-7)', async ({ page }) => {
  const g = guard(page);
  await page.goto('about:blank');
  await page.goto('./dissection/#/atlas?a=farlateral&st=1&h=R');
  await settle(page);
  const before = await page.evaluate(() => history.length);
  await page.keyboard.press('s');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => history.length)).toBe(before);
  expect((await stepNow(page) as unknown as { specimen: boolean }).specimen).toBe(false);
  await page.goto('./dissection/#/atlas?a=farlateral&st=2&h=L&c=aim');
  await page.reload();
  await settle(page);
  expect((await stepNow(page) as unknown as { cam: { preset: string | null } }).cam.preset).toBeNull();
  // the entry page from Kawase: the default approach's overview, as a reload of its link
  const planNow = () => page.evaluate(() => { const p = (window as unknown as { __atlas: { viewer: { plan: { group: string; camera: string } } } }).__atlas.viewer.plan; return [p.group, p.camera]; });
  await page.goto('./dissection/#/atlas?a=kawase&st=3&h=R');
  await page.reload();
  await settle(page);
  await page.locator('.dx-all a').click();
  await expect(page.locator('.panel .dx-entry')).toBeVisible();
  await settle(page);
  const inPage = await planNow();
  await page.reload();
  await settle(page);
  expect(inPage).toEqual(await planNow());
  expect(inPage).toEqual(['retrosigmoid', 'retrosigmoid']);
  // an approach the module does not have: the default approach's overview, said so
  await page.goto('about:blank');
  await page.goto('./dissection/#/atlas?a=nowhere&st=5&h=R');
  await settle(page);
  await expect(page.locator('.panel .dx-overview h2')).toHaveText('Retrosigmoid approach');
  await expect(page.locator('.link-note')).toContainText('nowhere');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('dissection: no 3D label is cut short; a long name goes on two lines, whole; the VII and VIII label points into the cerebellopontine angle (UI-2, UI-11, UI-10)', async ({ page }) => {
  const g = guard(page);
  const labels = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.labels > *')].filter((l) => !l.hidden)
    .map((l) => ({ text: l.textContent.replace(/\n/g, ' '), cut: l.scrollWidth > l.clientWidth, two: l.classList.contains('two') })));
  await page.goto('about:blank');
  for (const hash of ['a=farlateral&st=1&h=R', 'a=farlateral&st=2&h=L', 'a=farlateral&st=3&h=R', 'a=clinoidectomy&st=3&h=R', 'a=retrosigmoid&st=5&h=R']) {
    await page.goto(`./dissection/#/atlas?${hash}`);
    await page.reload();
    await settle(page);
    const ls = await labels();
    expect(ls.length, hash).toBeGreaterThan(2);
    expect(ls.filter((l) => l.cut).map((l) => l.text), hash).toEqual([]);
    if (hash.includes('st=2')) expect(ls.find((l) => l.text.startsWith('V3 segment'))).toEqual({ text: 'V3 segment of the vertebral artery (drawn by rule)', cut: false, two: true });
    if (hash.includes('st=1')) expect(ls.find((l) => l.text === 'C1 root')?.cut, hash).toBe(false);
  }
  // (at retrosigmoid step 5: the label's anchor lies medial to the meatus' opening on screen, not lateral in the petrous
  // bone where the facial nerve's centroid is)
  const at = await page.evaluate(() => {
    const v = (window as unknown as { __atlas: { viewer: { anchorFor(id: string): { x: number; y: number } | null } } }).__atlas.viewer;
    const i = [...document.querySelectorAll<HTMLElement>('.labels > *')].filter((l) => !l.hidden).findIndex((l) => l.textContent.startsWith('Facial and vestibulocochlear'));
    const ln = document.querySelectorAll('.leaders line')[i];
    return { x: Number(ln.getAttribute('x1')), meatus: v.anchorFor('lm_internal_acoustic_meatus_r')!.x, centroid: v.anchorFor('tb_facial_nerve_vii')!.x };
  });
  // (the right side, seen from behind: medial is to the left on screen)
  expect(at.centroid).toBeGreaterThan(at.meatus);
  expect(at.x).toBeLessThan(at.meatus);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('dissection: on a phone the header’s tabs have room and the panel links Sources and Credits (UI-3)', async ({ page }) => {
  const g = guard(page);
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('about:blank');
  await page.goto('./dissection/#/atlas?a=kawase&st=2&h=R');
  await settle(page);
  await expect(page.locator('.section-chip .chip-short')).toHaveText('Dissection');
  expect((await page.locator('header .nav').boundingBox())!.width).toBeGreaterThan(50);
  const links = page.locator('.panel .dx-pages a');
  await expect(links).toHaveText(['Sources', 'Credits']);
  for (const l of await links.all()) {
    const b = (await l.boundingBox())!;
    expect(b.y + b.height).toBeLessThanOrEqual(780);
  }
  await links.filter({ hasText: 'Sources' }).click();
  await expect(page.locator('h1', { hasText: 'Sources' })).toBeVisible();
  await page.goBack();
  await page.locator('.panel .dx-pages a', { hasText: 'Credits' }).click();
  await expect(page.locator('h1', { hasText: 'Credits and licences' })).toBeVisible();
  // wider: the header's tabs, and no second set in the panel
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('./dissection/#/atlas?a=kawase&st=2&h=R');
  await expect(page.locator('.section-chip .chip-long')).toHaveText('Skull base dissection');
  await expect(page.locator('.panel .dx-pages')).toBeHidden();
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

/** The PDF's page-wide rectangles filled darker than mid-grey: the sheet and its margins as printed with backgrounds
 * (Chromium paints the page margins of a dark page near-black, 0.0706 0.0706 0.0706 rg over the whole page). */
function darkSheets(buf: Buffer): string[] {
  const s = buf.toString('latin1');
  const out: string[] = [];
  for (const m of s.matchAll(/stream\r?\n/g)) {
    const st = m.index + m[0].length;
    let d = '';
    try { d = inflateSync(buf.subarray(st, s.indexOf('endstream', st))).toString('latin1'); } catch { continue; }
    for (const f of d.matchAll(/([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+rg\s+(?:\/\w+\s+gs\s+)?[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s+re\s+f/g)) {
      if (Number(f[4]) > 600 && Math.max(Number(f[1]), Number(f[2]), Number(f[3])) < 0.5) out.push(f[0].replace(/\s+/g, ' '));
    }
  }
  return out;
}

test('dissection: printed, a white sheet; the entry page prints its list; the Kawase approach fits one US Letter page with its sources (UI-6, UI-7, UI-13)', async ({ page }) => {
  const g = guard(page);
  const pages = (buf: Buffer) => (buf.toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
  await page.goto('about:blank');
  await page.goto('./dissection/#/atlas?h=R');
  await settle(page);
  await page.emulateMedia({ media: 'print' });
  const pr = page.locator('.dx-print');
  await expect(pr.locator('h1')).toHaveText('Approaches · right side');
  await expect(pr.locator('.dx-pr-steps > li')).toHaveCount(4);
  await expect(pr).toContainText('Anterior petrosectomy (Kawase) (6 steps)');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(255, 255, 255)');
  expect(pages(await page.pdf({ format: 'Letter', printBackground: true, preferCSSPageSize: true }))).toBe(1);
  for (const h of ['R', 'L']) {
    await page.emulateMedia({ media: 'screen' });
    await page.goto(`./dissection/#/atlas?a=kawase&h=${h}`);
    await page.reload();
    await settle(page);
    await page.emulateMedia({ media: 'print' });
    await expect(pr.locator('.dx-pr-refs')).toContainText('Sources:');
    // (on a page of its own, with its 10 mm margins: the other sections keep theirs, the verifiers' R2 on batch 1)
    expect(await pr.evaluate((e) => getComputedStyle(e).page)).toBe('dx');
    for (const format of ['Letter', 'A4'] as const) expect(pages(await page.pdf({ format, printBackground: true, preferCSSPageSize: true })), `${h} ${format}`).toBe(1);
  }
  // the dark theme, with backgrounds: a white sheet to its edges (the page margins printed near-black: the verifiers'
  // V1 on batch 1)
  await page.emulateMedia({ media: 'screen', colorScheme: 'dark' });
  for (const hash of ['a=kawase&h=R', 'h=L']) {
    await page.goto(`./dissection/#/atlas?${hash}`);
    await page.reload();
    await settle(page);
    await page.emulateMedia({ media: 'print', colorScheme: 'dark' });
    expect(await page.evaluate(() => [getComputedStyle(document.documentElement).colorScheme, getComputedStyle(document.body).backgroundColor]), hash).toEqual(['light', 'rgb(255, 255, 255)']);
    for (const format of ['Letter', 'A4'] as const) {
      const buf = await page.pdf({ format, printBackground: true, preferCSSPageSize: true });
      expect(pages(buf), `${hash} ${format}`).toBe(1);
      expect(darkSheets(buf), `${hash} ${format}`).toEqual([]);
    }
    await page.emulateMedia({ media: 'screen', colorScheme: 'dark' });
  }
  // (the check itself sees a dark page: the module's Sources page prints in the site's dark theme, as every section's)
  await page.goto('./dissection/#/sources');
  await page.reload();
  await page.waitForSelector('body[data-ready="1"]');
  expect(darkSheets(await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true })).length).toBeGreaterThan(0);
  await page.emulateMedia({ media: 'screen', colorScheme: 'light' });
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('dissection: the Kawase steps frame the middle fossa on a wide stage at the table only, not on a wide desktop window read through (UI-12, R1)', async ({ page }) => {
  const g = guard(page);
  const dist = () => page.evaluate(() => {
    const v = (window as unknown as { __atlas: { viewer: { camera: { position: { distanceTo(t: unknown): number } }; controls: { target: unknown } } } }).__atlas.viewer;
    return v.camera.position.distanceTo(v.controls.target);
  });
  await page.goto('about:blank');
  await page.goto('./dissection/#/atlas?a=kawase&st=1&h=R');
  await settle(page);
  const narrow = await dist();
  // a wide, short window: its stage is wider than 1.5 times its height, read through
  await page.setViewportSize({ width: 1600, height: 700 });
  await page.goto('./dissection/#/atlas?a=kawase&st=3&h=L');
  await page.reload();
  await settle(page);
  const box = (await page.locator('.stage').boundingBox())!;
  expect(box.width / box.height).toBeGreaterThan(1.5);
  expect(Math.abs((await dist()) - narrow)).toBeLessThan(1);
  // at the table: the step's region, nearer; and back when the table display is turned off
  await page.locator('[data-table]').click();
  await expect(page.locator('body')).toHaveAttribute('data-dxtable', '1');
  await expect.poll(dist).toBeLessThan(narrow * 0.75);
  await page.locator('[data-table]').click();
  await expect(page.locator('body')).not.toHaveAttribute('data-dxtable', '1');
  await expect.poll(async () => Math.abs((await dist()) - narrow)).toBeLessThan(1);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

/**
 * The craniocervical step's labels drawn now (n), and those off their structure (off): each label's leader starts on
 * its structure as drawn: the nearest of its vertices on screen within a few pixels; and the structure is what is seen
 * there: the viewer's pick (a click or hover) at the dot's centre and round its rim gives it, not a structure in front
 * of it (step 1 left: the artery's end lay behind the dural sac). With `minimise`, read as the legend's minimising ends,
 * before the next frame: the legend has asked for the picture's shift to change, and the picture and its labels on
 * screen are still the last frame's.
 */
async function craniocervicalLabels(page: Page, minimise = false) {
  return page.evaluate(async (minimise) => {
    if (minimise) {
      const box = document.querySelector('.legend-box') as HTMLDetailsElement;
      box.open = false;
      // (the legend's own handler runs first: it asks the viewer for the new shift; this one ends before any frame)
      await new Promise((r) => box.addEventListener('toggle', r, { once: true }));
    }
    type N = { visible: boolean; geometry: { getAttribute(n: string): { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number } }; position: { clone(): { set(x: number, y: number, z: number): unknown } }; updateMatrixWorld(): void; localToWorld(v: unknown): unknown };
    const v = (window as unknown as { __atlas: { viewer: { host: HTMLElement; camera: unknown; renderer: { domElement: HTMLElement }; items: Map<string, { kind: string; nodes: Record<string, N | undefined> }> } } }).__atlas.viewer;
    const r0 = v.renderer.domElement.getBoundingClientRect();
    // (what the viewer's pick gives at a place on the stage: the structure a click or hover there selects)
    const pick = (x: number, y: number) => ((v as any).pick(r0.left + x, r0.top + y, false) as { id: string | null } | null)?.id ?? null;
    const ID: Record<string, string> = { 'V3 segment': 'sp_ccj_vertebral_artery', 'C1 posterior arch': 'sp_ccj_c1', 'C1: posterior arch': 'sp_ccj_c1', 'C1 root': 'sp_ccj_root_c1', 'C2 root': 'sp_ccj_root_c2', 'Occipital bone': 'sp_ccj_occiput' };
    const W = v.host.clientWidth, H = v.host.clientHeight;
    const labels = [...document.querySelectorAll<HTMLElement>('.labels > *')].filter((l) => !l.hidden);
    const lines = [...document.querySelectorAll('.leaders line')];
    return { n: labels.length, off: labels.map((l, i) => {
      const text = l.textContent.replace(/\n/g, ' ');
      const id = Object.entries(ID).find(([k]) => text.startsWith(k))?.[1];
      const ax = Number(lines[i].getAttribute('x1')), ay = Number(lines[i].getAttribute('y1'));
      let d = Infinity;
      for (const n of Object.values(v.items.get(id ?? '')?.nodes ?? {})) {
        if (!n?.visible) continue;
        const pos = n.geometry.getAttribute('position');
        n.updateMatrixWorld();
        for (let k = 0; k < pos.count; k++) {
          const q = n.position.clone() as { set(x: number, y: number, z: number): unknown; project(c: unknown): { x: number; y: number } };
          q.set(pos.getX(k), pos.getY(k), pos.getZ(k));
          n.localToWorld(q);
          const p = q.project(v.camera);
          d = Math.min(d, Math.hypot((p.x + 1) / 2 * W - ax, (1 - p.y) / 2 * H - ay));
        }
      }
      // (the dot: radius 2 px, ui/stage.ts)
      const seen = [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].map(([dx, dy]) => pick(ax + dx, ay + dy));
      return { text, id: id ?? null, d: Math.round(d), seen: seen.filter((x) => x !== id) };
    }).filter((x) => !x.id || x.d > 4 || x.seen.length) };
  }, minimise);
}

test('dissection: on the craniocervical steps every label points at its own structure, seen under its dot (the artery and C1 at their point nearest the step’s region that the view shows: V3 and its follow-up)', async ({ page }) => {
  const g = guard(page);
  await page.goto('about:blank');
  let all = 0;
  for (const hash of ['a=farlateral&st=1&h=R', 'a=farlateral&st=1&h=L', 'a=farlateral&st=2&h=R', 'a=farlateral&st=2&h=L']) {
    await page.goto(`./dissection/#/atlas?${hash}`);
    await page.reload();
    await settle(page);
    // each label's leader starts on its structure as drawn, and the structure is what is seen there (craniocervicalLabels)
    const { n, off } = await craniocervicalLabels(page);
    expect(off, hash).toEqual([]);
    all += n;
  }
  // (the step's four labels on each side: 16)
  expect(all).toBe(16);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('dissection: on the craniocervical steps a label’s dot is on its structure also while the legend changes the picture’s shift, before the next frame: the viewer’s pick goes by the picture on screen (pull request 97’s CI)', async ({ page }) => {
  const g = guard(page);
  await page.goto('about:blank');
  // (step 1 left, where CI's label check picked the dural sac: the legend's box had grown and asked for a new shift, which
  // the camera took at once, while the picture and its labels waited for the next frame, on CI 0.4 s later)
  const hash = 'a=farlateral&st=1&h=L';
  await page.goto(`./dissection/#/atlas?${hash}`);
  await page.reload();
  await settle(page);
  const shift = () => page.evaluate(() => { const c = (window as unknown as { __atlas: { viewer: { camera: { view: { enabled: boolean; offsetX: number } | null } } } }).__atlas.viewer.camera; return c.view?.enabled ? -c.view.offsetX : 0; });
  expect(await shift(), hash).toBeGreaterThan(0);
  const before = await craniocervicalLabels(page, true);
  expect(before.off, hash).toEqual([]);
  expect(before.n, hash).toBe(4);
  // the next frame draws the picture and its labels with the legend's new shift: none, the legend minimised
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  expect(await shift(), hash).toBe(0);
  const after = await craniocervicalLabels(page);
  expect(after.off, hash).toEqual([]);
  expect(after.n, hash).toBe(4);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});
