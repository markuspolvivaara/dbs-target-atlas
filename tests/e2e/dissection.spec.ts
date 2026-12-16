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
