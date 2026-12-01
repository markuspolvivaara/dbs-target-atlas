import { expect, test, type Locator, type Page } from '@playwright/test';
import { openFold } from './fold';

/**
 * The technical parts of a card, folded until asked for (src/ui/fold.ts): how the model was made, what a view does not
 * show, what this project measured on the model. One test a behaviour. No picture comparisons.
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
  await page.waitForFunction(() => {
    const a = (window as unknown as { __atlas: { viewer: { isIdle(): boolean } } }).__atlas;
    return a.viewer.isIdle();
  }, null, { timeout: 30_000 });
  await page.waitForTimeout(400);
}

/** Open a view afresh and wait for it (a change of the hash alone would not load the page again). */
async function open(page: Page, url: string) {
  await page.goto('about:blank');
  await page.goto(url);
  await settle(page);
}

/** A part's heading button, by the heading's words. */
function part(scope: Page | Locator, heading: string | RegExp) {
  return { btn: scope.locator('.fold-btn', { hasText: heading }).first() };
}
/** The body a heading's button controls. */
async function bodyOf(page: Page, btn: Locator): Promise<Locator> {
  const id = await btn.getAttribute('aria-controls');
  expect(id, 'the heading names its body').toMatch(/^fold-\d+$/);
  return page.locator(`#${id}`);
}
const stored = (page: Page) => page.evaluate(() => localStorage.getItem('dbs-atlas-folds'));

test('a new visitor finds the technical parts closed and the rest of the card open', async ({ page }) => {
  const g = guard(page);
  await open(page, './dbs/#/atlas?i=pd&sel=stn');
  const card = page.locator('.panel .card.sel');
  const { btn } = part(card, 'Geometry');
  await expect(btn).toHaveAttribute('aria-expanded', 'false');
  await expect(btn).toHaveAttribute('type', 'button');
  const body = await bodyOf(page, btn);
  await expect(body).toBeHidden();
  await expect(body.locator('a')).toBeHidden();
  // (its text is in the page all the same, and the list stays a list: a heading, then its body)
  await expect(body).toContainText('DISTAL Medium');
  expect(await btn.evaluate((b) => [b.parentElement!.tagName, b.parentElement!.parentElement!.tagName, b.parentElement!.nextElementSibling!.tagName,
    b.parentElement!.nextElementSibling!.id === b.getAttribute('aria-controls')])).toEqual(['DT', 'DL', 'DD', true]);
  // the anatomy and the clinical parts are open, and are no buttons
  for (const open of ['Role and DBS relevance', 'Stimulation side effects', 'In this atlas', 'Centroid, MNI (mm)']) {
    const dt = card.locator('dt', { hasText: open });
    await expect(dt).toBeVisible();
    await expect(dt.locator('button')).toHaveCount(0);
    await expect(dt.locator('xpath=following-sibling::dd[1]')).toBeVisible();
  }
  // nothing is stored until something is opened
  expect(await stored(page)).toBeNull();
  // every section's technical parts start closed
  for (const [url, headings] of [
    ['./skullbase/#/atlas?g=transsylvian', ['How the craniotomy is drawn', 'How the brain is fitted', 'Not shown']],
    ['./skullbase/#/atlas?g=floor&sel=lm_foramen_ovale_r', ['How it was located']],
    ['./spine/#/atlas?r=lumbar&lv=L4', ['Vertebral canal (measured)', 'Foramen L4-L5 (measured)', 'Pedicles (measured) and published values']],
    ['./brainstem/#/atlas?g=sez_floor&sel=sez_infrafacial', ['How it is drawn here', 'Measured in this model', 'Geometry']],
    ['./tracts/#/atlas?sel=wm_af', ['Where its streamlines end (measured)', 'Geometry']],
    ['./cortex/#/atlas?v=lateral&sel=ctx_g_precentral', ['Borders (measured)', 'Tracts whose streamlines end here (measured)', 'Source']],
    ['./ventricles/#/atlas?g=ventricles&sel=ve_lateral_ventricle', ['Measured on this CT', 'Geometry']],
  ] as const) {
    await open(page, url);
    const all = page.locator('.panel .fold-btn');
    await expect(all.first()).toBeAttached();
    expect(await all.evaluateAll((bs) => bs.filter((b) => b.getAttribute('aria-expanded') !== 'false').length), url).toBe(0);
    for (const hd of headings) await expect(page.locator('.panel .fold-btn', { hasText: hd }).first(), `${url}: ${hd}`).toBeAttached();
    expect(await page.locator('.panel dd.fold-body').evaluateAll((ds) => ds.filter((d) => !d.hasAttribute('hidden')).length), url).toBe(0);
  }
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('a part opens and closes at its heading: the mouse, Enter and Space; the focus stays on the heading', async ({ page }) => {
  const g = guard(page);
  await open(page, './skullbase/#/atlas?g=transsylvian');
  const { btn } = part(page.locator('.panel'), 'How the craniotomy is drawn');
  const body = await bodyOf(page, btn);
  await expect(btn).toHaveAttribute('aria-expanded', 'false');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  await expect(body).toBeVisible();
  await expect(body).toContainText('Bone removed');
  await expect(btn).toBeFocused();
  // another kind in the same card stays closed
  await expect(part(page.locator('.panel'), 'Not shown').btn).toHaveAttribute('aria-expanded', 'false');
  await btn.click();
  await expect(btn).toHaveAttribute('aria-expanded', 'false');
  await expect(body).toBeHidden();
  // the keyboard: Enter opens, Space closes, and the focus does not move
  await btn.focus();
  await page.keyboard.press('Enter');
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  await expect(body).toBeVisible();
  await expect(btn).toBeFocused();
  await page.keyboard.press('Space');
  await expect(btn).toHaveAttribute('aria-expanded', 'false');
  await expect(body).toBeHidden();
  await expect(btn).toBeFocused();
  // the heading is at least as tall as a heading's line, and its name is the heading's words
  const line = await page.locator('.panel .card dt:not(.fold)').first().evaluate((dt) => dt.getBoundingClientRect().height);
  expect((await btn.boundingBox())!.height).toBeGreaterThanOrEqual(Math.floor(line));
  await expect(page.locator('.panel').getByRole('button', { name: 'How the craniotomy is drawn', exact: true })).toHaveCount(1);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('an opened kind stays open: on the next card, at another level, after a reload and in another section, until it is closed', async ({ page }) => {
  const g = guard(page);
  await open(page, './spine/#/atlas?r=lumbar&lv=L4');
  const panel = page.locator('.panel');
  await openFold(panel, 'Foramen L4-L5 (measured)');
  await expect(part(panel, 'Foramen L4-L5 (measured)').btn).toHaveAttribute('aria-expanded', 'true');
  expect(JSON.parse((await stored(page))!)).toEqual(['foramen-measured']);
  // another level: the heading names another foramen, the kind is the same; the other kinds stay closed
  await page.locator('.panel .chip', { hasText: /^L3$/ }).click();
  const l3 = part(panel, 'Foramen L3-L4 (measured)').btn;
  await expect(l3).toHaveAttribute('aria-expanded', 'true');
  await expect(await bodyOf(page, l3)).toBeVisible();
  await expect(part(panel, 'Vertebral canal (measured)').btn).toHaveAttribute('aria-expanded', 'false');
  // a structure's card, opened and then another structure's: Geometry stays open
  await panel.locator('.card.sel .linklike', { hasText: 'L3 vertebra' }).click();
  const card = page.locator('.panel .card.sel').filter({ has: page.locator('.close') });
  await openFold(card, 'Geometry');
  await expect(part(card, 'Source').btn).toHaveAttribute('aria-expanded', 'false');
  await page.reload();
  await settle(page);
  await expect(part(card, 'Geometry').btn).toHaveAttribute('aria-expanded', 'true');
  await expect(await bodyOf(page, part(card, 'Geometry').btn)).toBeVisible();
  await expect(part(card, 'Source').btn).toHaveAttribute('aria-expanded', 'false');
  // (the level's card again, in place of the structure's)
  await card.locator('.close').click();
  await expect(part(panel, 'Foramen L3-L4 (measured)').btn).toHaveAttribute('aria-expanded', 'true');
  // another section of the site: its Geometry is open too, its other parts closed
  await open(page, './dbs/#/atlas?i=pd&sel=stn');
  const dbs = page.locator('.panel .card.sel');
  await expect(part(dbs, 'Geometry').btn).toHaveAttribute('aria-expanded', 'true');
  await expect(await bodyOf(page, part(dbs, 'Geometry').btn)).toBeVisible();
  // closed there, it is closed everywhere, and stays so
  await part(dbs, 'Geometry').btn.click();
  await expect(part(dbs, 'Geometry').btn).toHaveAttribute('aria-expanded', 'false');
  expect(JSON.parse((await stored(page))!)).toEqual(['foramen-measured']);
  await open(page, './brainstem/#/atlas?g=sez_floor&sel=sez_infrafacial');
  await expect(part(page.locator('.panel .card.sel'), 'Geometry').btn).toHaveAttribute('aria-expanded', 'false');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('two parts of one kind shown together open and close together', async ({ page }) => {
  // the facial nerve's card in the cavernous sinus view: the nerve as measured on this model, and under "About" the
  // view's own card with the sinus as measured on it
  await open(page, './skullbase/#/atlas?g=cavernous&sel=tb_facial_nerve_vii');
  const both = page.locator('.panel .fold-btn[data-fold="measured"]');
  await expect(both).toHaveCount(2);
  expect(await both.evaluateAll((bs) => bs.map((b) => b.textContent))).toEqual(['On this model', 'Measured on this model']);
  const bodies = page.locator('.panel dd.fold-body[data-fold-body="measured"]');
  await page.locator('.panel details.more > summary', { hasText: 'About Cavernous sinus' }).click();
  await expect(both.nth(1)).toBeVisible();
  await expect(bodies.nth(0)).toBeHidden();
  await expect(bodies.nth(1)).toBeHidden();
  await both.nth(0).click();
  await expect(both.nth(0)).toHaveAttribute('aria-expanded', 'true');
  await expect(both.nth(1)).toHaveAttribute('aria-expanded', 'true');
  await expect(bodies.nth(0)).toBeVisible();
  await expect(bodies.nth(1)).toBeVisible();
  await expect(both.nth(0)).toBeFocused();
  await both.nth(1).click();
  await expect(both.nth(0)).toHaveAttribute('aria-expanded', 'false');
  await expect(bodies.nth(0)).toBeHidden();
  await expect(bodies.nth(1)).toBeHidden();
});

test('a jump into a folded part opens it first, for this visit only', async ({ page }) => {
  const g = guard(page);
  await open(page, './ventricles/#/atlas?g=ventricles');
  const pane = page.locator('.panel .pane:not([hidden])');
  await page.locator('.panel .sb-item', { hasText: 'Lateral ventricle' }).first().click();
  const card = page.locator('.panel .card.sel');
  await expect(card).toBeVisible();
  const geometry = part(card, 'Geometry').btn;
  await expect(geometry).toHaveAttribute('aria-expanded', 'false');
  // No row of the site jumps into a folded part today (its targets are the panel's blocks). So that the row's own code is
  // what is tested, the "Shape" jump's target, the shape slider's box, is moved into the card's closed Geometry part.
  await pane.evaluate((p) => {
    const body = p.querySelector('.card.sel dd.fold-body[data-fold-body="geometry"]')!;
    body.append(p.querySelector('section.card.scope[aria-label="Shape"]')!);
  });
  const shape = page.locator('.panel section.card.scope[aria-label="Shape"]');
  await expect(shape).toBeHidden();
  await pane.evaluate((p) => { p.scrollTop = 0; });
  await pane.locator('nav.jump-row').getByRole('button', { name: 'Shape', exact: true }).click();
  await expect(geometry).toHaveAttribute('aria-expanded', 'true');
  await expect(shape).toBeVisible();
  await expect(shape).toBeFocused();
  await expect.poll(() => shape.evaluate((el) => {
    const r = el.getBoundingClientRect(), p = el.closest('.pane')!.getBoundingClientRect();
    return r.top >= p.top - 1 && r.top < Math.min(p.bottom, window.innerHeight) - 10;
  })).toBe(true);
  // opened by the jump, not by the reader: not remembered
  expect(await stored(page)).toBeNull();
  await page.reload();
  await settle(page);
  await expect(part(page.locator('.panel .card.sel'), 'Geometry').btn).toHaveAttribute('aria-expanded', 'false');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('the browser’s find-in-page can open a part: hidden until found, opened for this visit when a match is in it', async ({ page }) => {
  const g = guard(page);
  await open(page, './skullbase/#/atlas?g=transsylvian');
  const panel = page.locator('.panel');
  const { btn } = part(panel, 'Not shown');
  const body = await bodyOf(page, btn);
  await expect(body).toHaveAttribute('hidden', 'until-found');
  expect(await body.evaluate((d) => { const s = getComputedStyle(d); return [s.display, s.contentVisibility, d.getBoundingClientRect().height]; })).toEqual(['block', 'hidden', 0]);
  // (what the browser sends to a part its search has found a match in, before it shows it)
  await body.evaluate((d) => d.dispatchEvent(new Event('beforematch', { bubbles: true })));
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  await expect(body).toBeVisible();
  expect(await stored(page)).toBeNull();
  // a press of the heading closes it again
  await btn.click();
  await expect(body).toBeHidden();
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('without storage the parts work, and a choice lasts for the page', async ({ page }) => {
  const g = guard(page);
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('The operation is insecure.', 'SecurityError'); } });
  });
  await open(page, './cortex/#/atlas?v=lateral&sel=ctx_g_precentral');
  const card = page.locator('.panel .card.sel');
  const { btn } = part(card, 'Borders (measured)');
  await expect(btn).toHaveAttribute('aria-expanded', 'false');
  await btn.click();
  const body = await bodyOf(page, btn);
  await expect(body).toBeVisible();
  // a neighbour picked in the opened part: the next card's borders are open too
  const next = (await body.locator('.linklike').first().innerText()).trim();
  await body.locator('.linklike').first().click();
  await expect(card.locator('h2')).toContainText(next);
  await expect(part(card, 'Borders (measured)').btn).toHaveAttribute('aria-expanded', 'true');
  await expect(await bodyOf(page, part(card, 'Borders (measured)').btn)).toBeVisible();
  // nothing was kept: closed again after a reload
  await page.reload();
  await settle(page);
  await expect(part(card, 'Borders (measured)').btn).toHaveAttribute('aria-expanded', 'false');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('on paper the folded parts are printed', async ({ page }) => {
  await open(page, './skullbase/#/atlas?g=transsylvian');
  const { btn } = part(page.locator('.panel'), 'Not shown');
  const body = await bodyOf(page, btn);
  await expect(body).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(body).toBeVisible();
  expect(await body.evaluate((d) => d.getBoundingClientRect().height)).toBeGreaterThan(10);
  await page.emulateMedia({ media: 'screen' });
  await expect(body).toBeHidden();
});

test('phone: the parts fold in the sheet, with headings a finger can hit @mobile', async ({ page }) => {
  const g = guard(page);
  await open(page, './skullbase/#/atlas?g=transsylvian');
  await expect(page.locator('.panel')).toHaveAttribute('data-sheet', 'peek');
  await page.locator('.sheet-handle').click();
  await expect(page.locator('.panel')).toHaveAttribute('data-sheet', 'full');
  const panel = page.locator('.panel');
  for (const hd of ['How the craniotomy is drawn', 'How the brain is fitted', 'Not shown']) {
    const b = part(panel, hd).btn;
    await expect(b).toHaveAttribute('aria-expanded', 'false');
    await b.scrollIntoViewIfNeeded();
    const box = (await b.boundingBox())!;
    expect(box.height, hd).toBeGreaterThanOrEqual(44);
    // inside the sheet, not wider than it
    const sheet = (await panel.boundingBox())!;
    expect(box.x, hd).toBeGreaterThanOrEqual(sheet.x);
    expect(box.x + box.width, hd).toBeLessThanOrEqual(sheet.x + sheet.width + 0.5);
  }
  const { btn } = part(panel, 'How the craniotomy is drawn');
  const body = await bodyOf(page, btn);
  await btn.tap();
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  await expect(body).toBeVisible();
  // the sheet stays open and does not scroll sideways
  await expect(page.locator('.panel')).toHaveAttribute('data-sheet', 'full');
  expect(await page.locator('.panel .pane:not([hidden])').evaluate((p) => p.scrollWidth <= p.clientWidth + 1)).toBe(true);
  await btn.tap();
  await expect(body).toBeHidden();
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});
