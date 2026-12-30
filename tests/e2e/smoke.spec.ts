import { expect, test, type Page } from '@playwright/test';
import { INDICATIONS } from '../../src/data/indications';
import { GROUPS } from '../../src/tracts/content';
import { HERNIATION_SHELVED } from '../../src/skullbase/herniation-text';
import { readFileSync } from 'node:fs';
import { openFold } from './fold';

/** Fail on any request that leaves the local server (no external runtime requests allowed). */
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
  // render the final frame synchronously so the screenshot never catches a half-animated camera
  await page.evaluate(() => {
    const v = (window as unknown as { __atlas: { viewer: { snapshot(): string } } }).__atlas.viewer;
    v.snapshot();
  });
}

/** Distinct colours in a downsampled copy of the WebGL canvas: a blank or broken render has very few. */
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

for (const ind of INDICATIONS) {
  test(`indication ${ind.id}: renders and matches the visual baseline`, async ({ page }) => {
    const g = guard(page);
    await page.goto(`./dbs/#/atlas?i=${ind.id}`);
    await settle(page);
    await expect(page.locator('.card h2').first()).toHaveText(ind.name);
    expect(await canvasColours(page)).toBeGreaterThan(40);
    await expect(page.locator('.stage')).toHaveScreenshot(`atlas-${ind.id}.png`);
    expect(g.external).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

test('symptom view, slices, lead and stimulation sphere', async ({ page }) => {
  const g = guard(page);
  await page.goto('./dbs/#/atlas?i=pd&s=pd-tremor&co=-12c&ax=-6&lead=0.5,0,60,15&stim=1,2');
  await settle(page);
  await expect(page.locator('.card h2').first()).toHaveText('Tremor');
  await expect(page.locator('.card').first()).toContainText('derived stand-in');
  await page.locator('#ptab-lead').click();
  await expect(page.locator('.lead-info table tbody tr')).toHaveCount(8);
  await expect(page.locator('.warn').filter({ hasText: 'not a volume-of-tissue-activated model' })).toBeVisible();
  await expect(page.locator('.stage')).toHaveScreenshot('atlas-pd-tremor-tools.png');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('measure, hover tooltip and dragging the lead along its axis', async ({ page }) => {
  await page.goto('./dbs/#/atlas?i=pd&c=coronal&ly=n1,t0,c0,g1,e1&lead=0.5,0,60,15');
  await settle(page);
  // screen position of the right lead's contact array (patient right appears on the viewer's left in the anterior view)
  const pt = await page.evaluate(() => {
    const v = (window as any).__atlas.viewer;
    const lead = v.leads.R.group.children[2];
    const p = lead.getWorldPosition(lead.position.clone()).project(v.camera);
    const r = v.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height };
  });
  // hover shows a tooltip
  await page.mouse.move(pt.x, pt.y);
  await expect(page.locator('.tip')).toBeVisible();
  // drag along the lead: depth changes and is written to the URL
  await page.mouse.down();
  await page.mouse.move(pt.x, pt.y + 40, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => new URL(page.url()).hash).not.toContain('lead=0.5%2C0%2C60');
  // measurement between two picked points
  await page.keyboard.press('m');
  await page.mouse.click(pt.x - 60, pt.y + 30);
  await page.mouse.click(pt.x + 60, pt.y + 30);
  await expect(page.locator('.measure-out')).toContainText(/Distance \d/);
});

test('state survives a reload through the URL hash', async ({ page }) => {
  await page.goto('./dbs/#/atlas?i=ts&s=ts-tics&h=L&sel=cm');
  await settle(page);
  await page.reload();
  await settle(page);
  await expect(page.locator('.card.sel h2')).toContainText('Centromedian');
  await expect(page.locator('[data-hemi="L"]')).toHaveAttribute('aria-pressed', 'true');
  expect(new URL(page.url()).hash).toContain('s=ts-tics');
});

test('other pages render without external requests', async ({ page }) => {
  const g = guard(page);
  await page.goto('./dbs/#/imaging?t=vim');
  await expect(page.locator('.page:not([hidden]) .card h2')).toHaveText('Ventral intermediate nucleus');
  await page.goto('./dbs/#/coords');
  await expect(page.locator('.coord h3')).toHaveText(['STN', 'GPi', 'Vim']);
  await page.fill('#acpc', '10');
  await expect(page.locator('.err')).toBeVisible();
  await page.goto('./dbs/#/refs');
  await page.fill('#ref-q', 'Horn');
  await expect(page.locator('.count')).toContainText('references');
  await page.goto('./dbs/#/credits');
  await expect(page.locator('.page:not([hidden]) h1')).toHaveText('Credits and licences');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('mobile layout: viewer above a bottom sheet @mobile', async ({ page }) => {
  const g = guard(page);
  await page.goto('./dbs/#/atlas?i=et');
  await settle(page);
  const stage = await page.locator('.stage').boundingBox();
  const panel = await page.locator('.panel').boundingBox();
  expect(stage!.height).toBeGreaterThan(250);
  expect(panel!.y).toBeGreaterThan(stage!.y + stage!.height - 40);
  await page.locator('.sheet-handle').click();
  await expect(page.locator('.panel')).toHaveAttribute('data-sheet', 'full');
  await expect(page).toHaveScreenshot('mobile-et.png');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('settings: hidden indications are remembered, links to them still work', async ({ page }) => {
  const g = guard(page);
  // default: the less common indications start hidden
  await page.goto('./dbs/#/atlas?i=pd');
  await settle(page);
  const chips = page.locator('.ind-chips .chip');
  await expect(chips).toHaveCount(6);
  for (const name of ["Parkinson's", 'Essential tremor', 'Generalized dystonia', 'Cervical dystonia', 'Focal hand dystonia', 'Epilepsy'])
    await expect(chips.filter({ hasText: name })).toHaveCount(1);
  await page.goto('./dbs/#/settings');
  await expect(page.locator('.page:not([hidden]) [aria-live="polite"]').last()).toContainText('6 of 11 indications shown');
  // change: show Tourette, hide focal hand dystonia
  await page.locator('input[data-ind="ts"]').check();
  await page.locator('input[data-ind="fhd"]').uncheck();
  // remembered across a reload
  await page.reload();
  await expect(page.locator('input[data-ind="ts"]')).toBeChecked();
  await expect(page.locator('input[data-ind="fhd"]')).not.toBeChecked();
  await page.goto('./dbs/#/atlas?i=pd');
  await settle(page);
  await expect(chips).toHaveCount(6);
  await expect(chips.filter({ hasText: 'Tourette' })).toHaveCount(1);
  await expect(chips.filter({ hasText: 'Focal hand' })).toHaveCount(0);
  // a shared link to a hidden indication still opens it, marked as hidden
  await page.goto('./dbs/#/atlas?i=holmes');
  await settle(page);
  await expect(page.locator('.card h2').first()).toHaveText('Holmes tremor');
  await expect(chips.filter({ hasText: 'Holmes tremor (hidden)' })).toHaveCount(1);
  // hiding the indication currently shown switches the atlas to the first visible one
  await page.goto('./dbs/#/atlas?i=pd');
  await settle(page);
  await page.goto('./dbs/#/settings');
  await page.locator('input[data-ind="pd"]').uncheck();
  await page.goto('./dbs/#/atlas');
  await settle(page);
  await expect(page.locator('.ind-chips .chip[aria-pressed="true"]')).not.toHaveText("Parkinson's");
  // show all, then back to the default set
  await page.goto('./dbs/#/settings');
  await page.getByRole('button', { name: 'Show all' }).click();
  await expect(page.locator('input[data-ind]:checked')).toHaveCount(11);
  await page.getByRole('button', { name: 'Reset to default' }).click();
  await expect(page.locator('input[data-ind]:checked')).toHaveCount(6);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('lead placement is remembered per target', async ({ page }) => {
  const g = guard(page);
  await page.goto('./dbs/#/atlas?i=pd&ly=n1,t0,c0,g1,e1');
  await settle(page);
  await page.locator('#ptab-lead').click();
  await page.locator('select[data-k="anchor"]').selectOption('c1');
  await page.locator('input[data-k="depth"]').fill('-1');
  await expect(page.locator('.lead-pref')).toContainText('Remembered for PD sweet spot');
  // another target gets its own (built-in) placement ...
  await page.locator('#ptab-overview').click();
  await page.locator('.ind-chips .chip', { hasText: 'Essential tremor' }).click();
  await page.locator('#ptab-lead').click();
  await expect(page.locator('select[data-k="anchor"]')).toHaveValue('centre');
  // ... and coming back restores PD's, also after a reload
  await page.locator('#ptab-overview').click();
  await page.locator('.ind-chips .chip', { hasText: "Parkinson's" }).click();
  await page.locator('#ptab-lead').click();
  await expect(page.locator('select[data-k="anchor"]')).toHaveValue('c1');
  await expect(page.locator('input[data-k="depth"]')).toHaveValue('-1');
  await page.goto('./dbs/#/atlas?i=pd&ly=n1,t0,c0,g1,e1');
  await settle(page);
  await page.locator('#ptab-lead').click();
  await expect(page.locator('select[data-k="anchor"]')).toHaveValue('c1');
  // a link that carries its own lead position wins over the remembered one
  await page.goto('./dbs/#/atlas?i=pd&lead=0.5,2,60,15,tip');
  await settle(page);
  await page.locator('#ptab-lead').click();
  await expect(page.locator('select[data-k="anchor"]')).toHaveValue('tip');
  await expect(page.locator('.lead-pref')).toContainText('From the link');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('legend: show/hide and highlight structures', async ({ page }) => {
  const g = guard(page);
  await page.goto('./dbs/#/atlas?i=et');
  await settle(page);
  await page.evaluate(() => { (document.querySelector('.legend-box') as HTMLDetailsElement).open = true; });
  const row = (text: string) => page.locator('.legend3d li', { hasText: text }).first();
  const item = (id: string) => page.evaluate((i) => {
    const it = (window as any).__atlas.viewer.items.get(i);
    const n = it.nodes.L;
    return { visible: n.visible, opacity: it.kind === 'lines' ? it.mat.opacity : n.material.opacity ?? 1, width: it.kind === 'lines' ? it.mat.linewidth : null };
  }, id);
  // hide the corticospinal tract
  await row('Corticospinal').locator('.eye').click();
  await expect(row('Corticospinal')).toHaveClass(/off/);
  expect((await item('cst')).visible).toBe(false);
  expect(new URL(page.url()).hash).toContain('hid=cst');
  // highlight the DRTT: brighter and thicker, the other tracts fade back so that it is seen among them, the nuclei
  // are left as they are (by default), card opens
  const before = await item('ndrtt');
  const nucleus = await item('vim');
  await row('Dentato-rubro').locator('.lg-item').click();
  await expect(row('Dentato-rubro')).toHaveClass(/on/);
  const drtt = await item('drtt');
  expect(drtt.opacity).toBe(1);
  expect(drtt.width).toBeGreaterThan(2);
  expect((await item('ndrtt')).opacity).toBeLessThan(before.opacity * 0.5);
  expect((await item('vim')).opacity).toBe(nucleus.opacity);
  await expect(page.locator('.card.sel h2')).toContainText('Dentato-rubro-thalamic');
  // the viewer's setting fades the nuclei back too, and is remembered
  await page.locator('.view-settings-btn').click();
  await page.getByLabel(/Fade the rest/).check();
  expect((await item('vim')).opacity).toBeLessThan(nucleus.opacity);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('atlas-view-prefs') ?? '{}').fadeOthers)).toBe(true);
  await page.getByLabel(/Fade the rest/).uncheck();
  await page.keyboard.press('Escape');
  expect((await item('vim')).opacity).toBe(nucleus.opacity);
  // clicking again clears the highlight, and the other tracts are drawn as before; "Show all" brings the hidden
  // tract back
  await row('Dentato-rubro').locator('.lg-item').click();
  await expect(row('Dentato-rubro')).not.toHaveClass(/on/);
  expect((await item('ndrtt')).opacity).toBe(before.opacity);
  await page.getByRole('button', { name: /Show all/ }).click();
  expect((await item('cst')).visible).toBe(true);
  // hidden items reset when the view changes
  await row('Corticospinal').locator('.eye').click();
  await page.locator('.ind-chips .chip', { hasText: "Parkinson's" }).click();
  expect(new URL(page.url()).hash).not.toContain('hid=');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('slices: cut away the structures on the patient\'s left or right half, slices stay whole', async ({ page }) => {
  const g = guard(page);
  await page.goto('./dbs/#/atlas?i=pd&c=coronal&co=-13&ax=-6');
  await settle(page);
  await page.locator('#ptab-slices').click();
  const state = () => page.evaluate(() => {
    const v = (window as any).__atlas.viewer;
    const p = v.clipPlanes.map((q: any) => [Math.round(q.normal.x) + 0, Math.round(q.constant) + 0]);
    const m = v.slices.material;
    return { planes: p, slicePlanes: m ? (m.clippingPlanes?.length ?? 0) : -1, stnMat: v.items.get('stn').mats.solid.clippingPlanes.length };
  });
  expect((await state()).planes).toEqual([]);
  // patient's right half removed: keep x <= 0 (world normal -x)
  await page.locator('input[name="cutside"][value="R"]').check();
  await expect.poll(async () => (await state()).planes).toEqual([[-1, 0]]);
  // structures are cut, the slice image is not
  expect(await state()).toMatchObject({ slicePlanes: 0, stnMat: 1 });
  expect(new URL(page.url()).hash).toContain('cut=R');
  await page.locator('input[name="cutside"][value="L"]').check();
  await expect.poll(async () => (await state()).planes).toEqual([[1, 0]]);
  // markers on the removed half are hidden too
  const markers = await page.evaluate(() => (window as any).__atlas.viewer.markerGroup.children.filter((m: any) => m.visible).map((m: any) => m.userData.side));
  expect(markers.length).toBeGreaterThan(0);
  expect(markers).not.toContain('L');
  await expect(page.locator('.stage')).toHaveScreenshot('atlas-pd-cut-left.png');
  await page.locator('input[name="cutside"][value="none"]').check();
  await expect.poll(async () => (await state()).planes).toEqual([]);
  expect(await state()).toMatchObject({ slicePlanes: 0 });
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('labels: all / hover / off, legend hover, fade while moving', async ({ page }) => {
  const g = guard(page);
  // re-render, then read the visible labels (labels are laid out on every render)
  const shown = () => page.evaluate(() => {
    const v = (window as any).__atlas.viewer; v.renderer.render(v.scene, v.camera);
    return [...document.querySelectorAll('.labels > span')].filter((e) => !(e as HTMLElement).hidden).map((e) => e.textContent);
  });
  const lines = () => page.evaluate(() => document.querySelectorAll('.leaders line').length);
  // default: hover mode, nothing drawn over the anatomy
  await page.goto('./dbs/#/atlas?i=pd');
  await settle(page);
  await expect.poll(shown).toEqual([]);
  await expect(page.locator('.toolbar [data-labels="hover"]')).toHaveAttribute('aria-pressed', 'true');
  // hovering a legend row labels that structure in 3D, with a leader line
  await page.evaluate(() => { (document.querySelector('.legend-box') as HTMLDetailsElement).open = true; });
  await page.locator('.legend3d li', { hasText: 'Red nucleus' }).hover();
  await expect.poll(shown).toEqual(['Red nucleus']);
  expect(await lines()).toBe(1);
  await page.mouse.move(5, 5);
  await expect.poll(shown).toEqual([]);
  // the selected structure keeps its label
  await page.locator('.legend3d li', { hasText: 'Substantia nigra' }).locator('.lg-item').click();
  await page.mouse.move(5, 5);     // (the legend is drawn again: the pointer would rest on another row, hovering it)
  await expect.poll(shown).toEqual(['Substantia nigra pars reticulata']);
  // all: every highlighted structure and primary marker, one leader line each
  await page.locator('.toolbar [data-labels="all"]').click();
  await expect.poll(async () => (await shown()).length).toBeGreaterThan(2);
  const all = await shown();
  // (the STN whole, the default: its zones' 'dorsolateral STN' label appears only with stn=z)
  expect(all).toEqual(expect.arrayContaining(['PD sweet spot', 'STN']));
  expect(await lines()).toBe(all.length);
  expect(new URL(page.url()).hash).toContain('lb=a');
  // fade while the camera moves
  await page.evaluate(() => (window as any).__atlas.viewer.controls.dispatchEvent({ type: 'start' }));
  await expect(page.locator('.stage')).toHaveClass(/moving/);
  await page.evaluate(() => (window as any).__atlas.viewer.controls.dispatchEvent({ type: 'end' }));
  await expect(page.locator('.stage')).not.toHaveClass(/moving/);
  // off: clean images, even with a selection
  await page.locator('.toolbar [data-labels="off"]').click();
  await expect.poll(shown).toEqual([]);
  expect(await lines()).toBe(0);
  expect(new URL(page.url()).hash).toContain('lb=0');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('slices: switch between T1, T2 and PD', async ({ page }) => {
  const g = guard(page);
  await page.goto('./dbs/#/atlas?i=pd&co=-13');
  await settle(page);
  const cur = () => page.evaluate(() => (window as any).__atlas.viewer.slices.current);
  // mean grey value of the coronal slice texture near the lateral ventricles (CSF): dark on T1, bright on T2
  const csf = () => page.evaluate(() => {
    const t = (window as any).__atlas.viewer.slices.material.uniforms.uHi.value;
    const [nx, ny] = [t.image.width, t.image.height];
    const d = t.image.data as Uint8Array;
    // crop origin is at (-36, -48, -30) mm, 0.5 mm voxels: ventricle body near x = -4, y = 0, z = 12
    const i = Math.round((-4 + 36) / 0.5), j = Math.round((0 + 48) / 0.5), k = Math.round((12 + 30) / 0.5);
    let s = 0, n = 0;
    for (let dk = -2; dk <= 2; dk++) for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { s += d[(k + dk) * nx * ny + (j + dj) * nx + (i + di)]; n++; }
    return s / n;
  });
  await expect.poll(cur).toBe('t1');
  const t1 = await csf();
  await page.locator('#ptab-slices').click();
  await page.locator('input[name="sliceseq"][value="t2"]').check();
  await expect.poll(cur).toBe('t2');
  const t2 = await csf();
  expect(t2).toBeGreaterThan(t1 + 40); // CSF bright on T2, dark on T1
  expect(new URL(page.url()).hash).toContain('seq=t2');
  await page.locator('input[name="sliceseq"][value="pd"]').check();
  await expect.poll(cur).toBe('pd');
  await page.locator('input[name="sliceseq"][value="t1"]').check();
  await expect.poll(cur).toBe('t1');
  // a link opens with its sequence
  await page.goto('./dbs/#/atlas?i=pd&co=-13&seq=pd');
  await settle(page);
  await expect.poll(cur).toBe('pd');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('home page: sections, light load, and old links forward to the DBS section', async ({ page }) => {
  const g = guard(page);
  const scripts: string[] = [];
  page.on('request', (r) => { if (r.resourceType() === 'script') scripts.push(r.url()); });
  await page.goto('./');
  await expect(page.locator('h1')).toHaveText('Open Neuroanatomy Atlas');
  // the modules from the more basic to the more specialised, the spine last; each card is a link over its own image
  await expect(page.locator('.section-card')).toHaveCount(11);
  // (the ten cards of the main and alternative groups, in their order, then the Beta group's one)
  expect(await page.locator('.section-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-section')))).toEqual(['cortex', 'tracts', 'skullbase', 'brainstem', 'ventricles', 'vascular', 'dbs', 'spine', 'skullbase-v1', 'skullbase-ct', 'dissection']);
  expect(await page.locator('main > .section-grid .section-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-section')))).toEqual(['cortex', 'tracts', 'skullbase', 'brainstem', 'ventricles', 'vascular', 'dbs', 'spine']);
  // the Beta group: its heading, its line, and the one card, which opens the module
  await expect(page.locator('.beta-modules > h2')).toHaveText('Beta');
  await expect(page.locator('.beta-modules > .aside')).toHaveText('Modules still being built. Their content is incomplete and has not been fully reviewed.');
  expect(await page.locator('.beta-modules .section-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-section')))).toEqual(['dissection']);
  await expect(page.locator('.beta-modules a.section-card[data-section="dissection"]')).toHaveAttribute('href', './dissection/');
  await expect(page.locator('a.section-card[data-section="dbs"]')).toHaveAttribute('href', './dbs/');
  await expect(page.locator('a.section-card[data-section="tracts"]')).toHaveAttribute('href', './tracts/');
  // the skull base's earlier versions sit apart, under Alternative versions
  await expect(page.locator('.alt-versions > h2')).toHaveText('Alternative versions');
  expect(await page.locator('.alt-versions .section-card').evaluateAll((els) => els.map((e) => e.getAttribute('data-section')))).toEqual(['skullbase-v1', 'skullbase-ct']);
  for (const id of ['cortex', 'tracts', 'skullbase', 'brainstem', 'ventricles', 'vascular', 'dbs', 'spine', 'skullbase-v1', 'skullbase-ct', 'dissection']) {
    const ok = await page.evaluate(async (u) => (await fetch(u)).ok, `./assets/home/${id}.webp`);
    expect(ok, id).toBe(true);
  }
  expect(scripts.some((u) => /three-/.test(u))).toBe(false); // no 3D engine on the home page
  // open the DBS section from the home page; the header leads back
  await page.locator('a.section-card[data-section="dbs"]').click();
  await settle(page);
  await expect(page.locator('.section-chip')).toContainText('DBS targets');
  // the section menu switches to the white-matter section and back
  await page.locator('.section-chip').click();
  await expect(page.locator('.section-menu [aria-current="page"]')).toHaveText('DBS targets');
  await page.locator('.section-menu a', { hasText: 'White-matter tracts' }).click();
  await settle(page);
  await expect(page).toHaveTitle(/· White-matter tracts · Open Neuroanatomy Atlas$/);
  await page.locator('.section-chip').press('ArrowDown');
  await expect(page.locator('.section-menu')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.section-menu')).toBeHidden();
  await page.locator('.section-chip').click();
  await page.locator('.section-menu a', { hasText: 'DBS targets' }).click();
  await settle(page);
  await expect(page).toHaveTitle(/· DBS targets · Open Neuroanatomy Atlas$/);
  await page.locator('a.brand').click();
  await expect(page.locator('h1')).toHaveText('Open Neuroanatomy Atlas');
  // a link shared before the restructure still opens the same view
  await page.goto('./#/atlas?i=et&s=et-head');
  await page.waitForURL(/\/dbs\/#\/atlas\?i=et&s=et-head/);
  await settle(page);
  await expect(page.locator('.card h2').first()).toHaveText('Head tremor');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// ---------------------------------------------------------------- white-matter section
for (const g of GROUPS) {
  test(`tract group ${g.id}: renders and matches the visual baseline`, async ({ page }) => {
    const gd = guard(page);
    await page.goto(`./tracts/#/atlas?g=${g.id}`);
    await settle(page);
    await expect(page.locator('.pane:not([hidden]) .card h2').first()).toHaveText(g.name);
    await expect(page.locator('.tract-btn')).toHaveCount(g.tractIds.length);
    await expect(page.locator(`[data-hemi="${g.hemi}"]`)).toHaveAttribute('aria-pressed', 'true');
    expect(await canvasColours(page)).toBeGreaterThan(40);
    await expect(page.locator('.stage')).toHaveScreenshot(`tracts-${g.id}.png`);
    expect(gd.external).toEqual([]);
    expect(gd.errors).toEqual([]);
  });
}

test('tract card: sourced sections, measured connections, highlight and the URL', async ({ page }) => {
  const g = guard(page);
  await page.goto('./tracts/#/atlas?g=language');
  await settle(page);
  await page.locator('.tract-btn[data-tract="wm_ifof"]').click();
  const card = page.locator('.card.sel');
  await expect(card.locator('h2')).toHaveText('Inferior fronto-occipital fasciculus (IFOF)');
  for (const dt of ['Course', 'Connections', 'Where its streamlines end (measured)', 'Function', 'Surgical relevance', 'Geometry']) await expect(card.locator('dt', { hasText: dt }).first()).toBeVisible();
  await expect(card.locator('.tract-ends')).toContainText('Left: ');
  // every list item carries at least one source link
  const items = card.locator('.evidence li');
  const n = await items.count();
  for (let i = 0; i < n; i++) expect(await items.nth(i).locator('a.src').count()).toBeGreaterThan(0);
  await expect(page).toHaveTitle(/^Inferior fronto-occipital fasciculus · White-matter tracts · Open Neuroanatomy Atlas$/);
  expect(new URL(page.url()).hash).toContain('sel=wm_ifof');
  // a selected tract outside the group is added to the view; the cortex it names is highlighted
  await page.goto('./tracts/#/atlas?g=visual&sel=wm_fat&h=L');
  await settle(page);
  await expect(page.locator('.legend3d')).toContainText('Supplementary motor area');
  // the keyboard steps through the group
  await page.locator('body').press(']');
  await expect.poll(() => new URL(page.url()).hash).toContain('sel=wm_or');
  // a reload keeps the view
  await page.goto('./tracts/#/atlas?g=slf&sel=wm_slf2&h=R&ax=12&seq=t2&lb=0');
  await settle(page);
  await page.reload();
  await settle(page);
  const st = await page.evaluate(() => (window as unknown as { __atlas: { state(): { grp: string; sel: string; hemi: string; sliceSeq: string; labels: string; clip: { axial: { on: boolean; mm: number } } } } }).__atlas.state());
  expect([st.grp, st.sel, st.hemi, st.sliceSeq, st.labels, st.clip.axial.on, st.clip.axial.mm]).toEqual(['slf', 'wm_slf2', 'R', 't2', 'off', true, 12]);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('tracts section: references, credits and the way home', async ({ page }) => {
  const g = guard(page);
  await page.goto('./tracts/#/refs');
  await page.fill('#ref-q', 'Meyer');
  await expect(page.locator('.count')).toContainText('reference');
  // an atlas is found by the name the cards call it by, too
  await page.fill('#ref-q', 'NextBrain');
  await expect(page.locator('.count')).toHaveText('1 reference');
  await expect(page.locator('#ref-casamitjana2025')).toBeVisible();
  await page.goto('./tracts/#/credits');
  await expect(page.locator('.page:not([hidden]) h1')).toHaveText('Credits and licences');
  await expect(page.locator('#hcp1065')).toContainText('CC BY-SA 4.0');
  await expect(page.locator('#hcp blockquote')).toContainText('Human Connectome Project');
  await page.locator('a.brand').click();
  await expect(page.locator('h1')).toHaveText('Open Neuroanatomy Atlas');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('tracts on a phone: viewer above the bottom sheet @mobile', async ({ page }) => {
  const g = guard(page);
  await page.goto('./tracts/#/atlas?g=motor');
  await settle(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.locator('.ptab', { hasText: 'Tracts' }).click();
  await page.locator('.tract-btn[data-tract="wm_cst"]').click();
  await expect(page.locator('.card.sel h2')).toContainText('Corticospinal tract');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('core and extended tracts stay separate; the switch moves between them', async ({ page }) => {
  const g = guard(page);
  await page.goto('./tracts/#/atlas?g=language');
  await settle(page);
  await expect(page.locator('.tier-btn[data-tier="core"]')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.tier-btn[data-tier="extended"]').click();
  await settle(page);
  expect(new URL(page.url()).hash).toContain('g=ext_language');
  // (four: the acoustic radiation, withdrawn in the site audit's B4, is back as a shell)
  await expect(page.locator('.tract-btn')).toHaveCount(4);
  // only extended groups are offered while the extended set is open
  await expect(page.locator('.grp-chips .chip', { hasText: 'Vision' })).toHaveCount(0);
  // "All" is offered first in the function row of each set
  await expect(page.locator('.grp-chips').first().locator('.chip').first()).toHaveText('All');
  await page.locator('.tier-btn[data-tier="core"]').click();
  await page.locator('.grp-chips').first().locator('.chip', { hasText: /^All$/ }).click();
  await expect(page.locator('.tract-btn[data-tract="wm_cc"]')).toBeVisible();
  await page.locator('.tier-btn[data-tier="extended"]').click();
  await page.locator('.tract-btn[data-tract="wm_mdlf"]').click();
  await expect(page.locator('.card.sel .eyebrow')).toHaveText('Association tract · Extended');
  await page.locator('.tier-btn[data-tier="core"]').click();
  expect(new URL(page.url()).hash).toContain('g=language');
  // the fornix is a core tract, with the pipeline's own alignment note
  await page.goto('./tracts/#/atlas?g=limbic&sel=wm_fx');
  await settle(page);
  await expect(page.locator('.card.sel dt', { hasText: 'Checked by this project’s pipeline' })).toBeVisible();
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// ---------------------------------------------------------------- skull-base section
// group ids and names as src/skullbase/groups.ts builds them (Playwright cannot import the generated JSON it uses)
const SB_REGIONS = JSON.parse(readFileSync(new URL('../../src/data/generated/sb-regions.json', import.meta.url), 'utf8')) as { landmark: string }[];
const slug = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
const SB_GROUPS = [
  { id: 'floor', name: 'Cranial floor' },
  ...SB_REGIONS.map((r) => ({ id: `near_${slug(r.landmark)}`, name: `Around the ${r.landmark.toLowerCase()}` })),
  { id: 'nerves', name: 'Cranial nerves' }, { id: 'arteries', name: 'Arteries' }, { id: 'veins', name: 'Veins and dural sinuses' },
  ...['All bones', 'Sphenoid bone', 'Temporal bone', 'Occipital bone', 'Frontal and ethmoid bones', 'Parietal bone'].map((n) => ({ id: `bone_${slug(n)}`, name: n })),
];
for (const g of SB_GROUPS) {
  test(`skull base ${g.id}: renders and matches the visual baseline`, async ({ page }) => {
    const gd = guard(page);
    await page.goto(`./skullbase-v1/#/atlas?g=${g.id}`);
    await settle(page);
    await expect(page.locator('.pane:not([hidden]) .card h2').first()).toHaveText(g.name);
    expect(await canvasColours(page)).toBeGreaterThan(40);
    await expect(page.locator('.stage')).toHaveScreenshot(`skull-${g.id}.png`);
    expect(gd.external).toEqual([]);
    expect(gd.errors).toEqual([]);
  });
}
// v1's surgical views: v3's craniotomies cut on Z-Anatomy's own skull, over its own brain and hindbrain (no baselines yet)
test('skull base v1: the surgical and temporal-bone views render on Z-Anatomy\u2019s own skull, brain and ear', async ({ page }) => {
  const gd = guard(page);
  const views: [string, string, string?][] = [['transsylvian', 'Pterional transsylvian approach', 'op'], ['lso', 'Lateral supraorbital approach', 'll'],
    ['interhemispheric', 'Interhemispheric transcallosal approach', 'ih'], ['telovelar', 'Telovelar approach', 'tv'],
    ['retrosigmoid', 'Retrosigmoid approach', 'rs'], ['orbitozygomatic', 'Orbitozygomatic approach'], ['far_lateral', 'Far lateral approach'],
    ['kawase', 'Anterior petrosectomy (Kawase approach)']];
  for (const [id, name, morph] of views) {
    await page.goto(`./skullbase-v1/#/atlas?g=${id}${morph ? `&${morph}=100` : ''}`);
    await settle(page);
    await expect(page.locator('.pane:not([hidden]) .card h2').first()).toHaveText(name);
    await expect(page.locator('.pane:not([hidden]) article.card').last()).toContainText('Z-Anatomy');
    await expect(page.locator('.pane:not([hidden]) article.card').last()).not.toContainText('this CT');
    expect(await canvasColours(page), id).toBeGreaterThan(40);
  }
  // the temporal-bone views: Z-Anatomy's own ear, what it lacks drawn by rule and said so
  for (const [id, name] of [['temporal', 'Temporal bones'], ['ear_r', 'Right temporal bone'], ['ear_l', 'Left temporal bone'],
    ['facial', 'Facial nerve'], ['inner_ear', 'Inner ear'], ['middle_ear', 'Middle ear']]) {
    await page.goto(`./skullbase-v1/#/atlas?g=${id}`);
    await settle(page);
    await expect(page.locator('.pane:not([hidden]) .card h2').first()).toHaveText(name);
    await expect(page.locator('.pane:not([hidden]) .card').first()).toContainText('Z-Anatomy');
    expect(await canvasColours(page), id).toBeGreaterThan(40);
  }
  await expect(page.locator('.pane:not([hidden]) .card').first()).not.toContainText('OpenEar');
  expect(gd.external).toEqual([]);
  expect(gd.errors).toEqual([]);
});
// the detailed model (CT): a few groups
for (const id of ['floor', 'arteries', 'nerves', 'bone_sphenoid_bone']) {
  test(`skull base (detailed) ${id}: renders and matches the visual baseline`, async ({ page }) => {
    const gd = guard(page);
    await page.goto(`./skullbase-ct/#/atlas?g=${id}`);
    await settle(page);
    expect(await canvasColours(page)).toBeGreaterThan(40);
    await expect(page.locator('.stage')).toHaveScreenshot(`skullct-${id}.png`);
    expect(gd.external).toEqual([]);
    expect(gd.errors).toEqual([]);
  });
}

// the temporal-bone model (v3): every view
const SB_V3_GROUPS = ['floor', 'nerves', 'temporal', 'ear_r', 'ear_l', 'facial', 'inner_ear', 'middle_ear', 'arteries', 'veins', 'transsylvian', 'lso', 'interhemispheric', 'telovelar'];
for (const id of SB_V3_GROUPS) {
  test(`skull base (temporal bone) ${id}: renders and matches the visual baseline`, async ({ page }) => {
    const gd = guard(page);
    await page.goto(`./skullbase/#/atlas?g=${id}`);
    await settle(page);
    expect(await canvasColours(page)).toBeGreaterThan(40);
    await expect(page.locator('.stage')).toHaveScreenshot(`skullv3-${id}.png`);
    expect(gd.external).toEqual([]);
    expect(gd.errors).toEqual([]);
  });
}

// the newer views (their macOS baselines taken on the MacBook, 2026-12-07)
for (const id of ['orbitozygomatic', 'far_lateral', 'kawase', 'knosp_3b', 'koos_iv', 'meningioma_petroclival', 'trigeminal_mvd', 'trigeminal_percutaneous', ...(HERNIATION_SHELVED ? [] : ['herniation_tonsillar'])]) {
  test(`skull base (temporal bone) ${id}: renders and matches the visual baseline`, async ({ page }) => {
    const gd = guard(page);
    await page.goto(`./skullbase/#/atlas?g=${id}`);
    await settle(page);
    expect(await canvasColours(page)).toBeGreaterThan(40);
    await expect(page.locator('.stage')).toHaveScreenshot(`skullv3-${id}.png`);
    expect(gd.external).toEqual([]);
    expect(gd.errors).toEqual([]);
  });
}

test('skull base tumours: grade chips, the Knosp section, opened views and the Grading page', async ({ page }) => {
  const g = guard(page);
  await page.goto('./skullbase/#/atlas?g=knosp_3a');
  await settle(page);
  await expect(page.locator('.grade-chips .chip')).toHaveCount(6);
  await expect(page.locator('.grade-chips .chip[aria-pressed="true"]')).toHaveText('3A');
  await expect(page.locator('.pane:not([hidden]) article.card').first()).toContainText('Araujo-Castro 2021');
  await page.locator('#sb-section').uncheck();
  await expect.poll(() => page.url()).toContain('sec=0');
  await page.locator('.grade-chips .chip', { hasText: '4' }).click();
  await expect.poll(() => page.url()).toContain('g=knosp_4');
  // a schwannoma opens with the cerebellum drawn back
  await page.goto('./skullbase/#/atlas?g=koos_iii');
  await settle(page);
  await expect(page.locator('input[data-morph="retrosigmoid"]')).toHaveValue('100');
  await page.goto('./skullbase/#/grading');
  await expect(page.locator('.grade-table')).toHaveCount(5);
  await expect(page.locator('#knosp .drawn-tag')).toHaveCount(6);
  expect(g.errors).toEqual([]);
});

test('skull base v1 tumours: Knosp 0 to 3A on Z-Anatomy, opened views and the Grading page', async ({ page }) => {
  const g = guard(page);
  await page.goto('./skullbase-v1/#/atlas?g=knosp_3a');
  await settle(page);
  await expect(page.locator('.grade-chips .chip')).toHaveCount(4);
  await expect(page.locator('.pane:not([hidden]) article.card').first()).toContainText('Z-Anatomy');
  expect(await canvasColours(page)).toBeGreaterThan(40);
  for (const id of ['koos_iii', 'meningioma_petroclival', 'meningioma_foramen_magnum']) {
    await page.goto(`./skullbase-v1/#/atlas?g=${id}`);
    await settle(page);
    await expect(page.locator('.pane:not([hidden]) article.card').first()).not.toContainText('this CT');
    expect(await canvasColours(page), id).toBeGreaterThan(40);
  }
  await page.goto('./skullbase-v1/#/atlas?g=koos_iii');
  await settle(page);
  await expect(page.locator('input[data-morph="retrosigmoid"]')).toHaveValue('100');
  await page.goto('./skullbase-v1/#/grading');
  await expect(page.locator('.grade-table')).toHaveCount(5);
  await expect(page.locator('#knosp .drawn-tag')).toHaveCount(4);
  await expect(page.locator('#koos .drawn-tag')).toHaveCount(4);
  expect(g.errors).toEqual([]);
});

test('skull base (temporal bone): the model switch, sourced cards, the other ears and the fit report', async ({ page }) => {
  const g = guard(page);
  await page.goto('./skullbase/#/atlas');
  await settle(page);
  // three models; this one opens on both temporal bones
  await expect(page.locator('.model-chips .chip')).toHaveCount(3);
  await expect(page.locator('.model-chips .chip[aria-pressed="true"]')).toHaveText('Skull base');
  await expect(page.locator('.pane:not([hidden]) article.card h2').first()).toHaveText('Cranial floor');
  await expect(page.locator('.pane:not([hidden]) article.card').first()).toContainText('correlation of bone');
  // the facial nerve: published segments, and this model's own
  await page.goto('./skullbase/#/atlas?g=facial&sel=tb_facial_nerve_vii');
  await settle(page);
  const card = page.locator('.card.sel');
  await expect(card).toContainText('Kalaiarasi 2018');
  await expect(card).toContainText('On this model');
  await expect(card).toContainText('tympanic');
  // a landmark: where two other ears put it
  await page.goto('./skullbase/#/atlas?g=facial&sel=lm_geniculate_ganglion_r');
  await settle(page);
  await expect(page.locator('.card.sel')).toContainText('Another ear');
  await expect(page.locator('.card.sel')).toContainText('EPSILON');
  // a cranial nerve: routed through the CT, with how far through bone and from its fitted course; a foramen: how it was located
  await page.goto('./skullbase/#/atlas?g=nerves&sel=tb_mandibular_nerve_v3');
  await settle(page);
  await expect(page.locator('.card.sel')).toContainText('foramen ovale');
  await expect(page.locator('.card.sel')).toContainText('Romano 2019');
  await page.goto('./skullbase/#/atlas?g=floor&sel=lm_foramen_ovale_r');
  await settle(page);
  await expect(page.locator('.card.sel')).toContainText('How it was located');
  // systems combine: arteries with the cranial nerves, in the view, the legend and the link
  await page.goto('./skullbase/#/atlas?g=arteries');
  await settle(page);
  await page.locator('.grp-chips[aria-label="Systems"] .chip[data-v="nerves"]').click();
  await settle(page);
  await expect(page.locator('.grp-chips[aria-label="Systems"] .chip[aria-pressed="true"]')).toHaveCount(2);
  await expect.poll(() => new URL(page.url()).hash).toContain('with=nerves');
  await expect(page.locator('.legend3d')).toContainText('Arteries');
  await expect(page.locator('.legend3d')).toContainText('Nerves');
  await page.locator('.grp-chips[aria-label="Systems"] .chip[data-v="arteries"]').click();   // removes it again
  await settle(page);
  await expect(page.locator('.grp-chips[aria-label="Systems"] .chip[aria-pressed="true"]')).toHaveText('Cranial nerves');
  // the rule-built nerve says so
  await page.goto('./skullbase/#/atlas?g=facial&sel=tb_greater_petrosal_nerve');
  await settle(page);
  await expect(page.locator('.card.sel .schematic-note')).toContainText('Drawn by rule');
  // switching to v2 keeps the camera link working and lands on v2's default view
  await page.locator('.model-chips .chip[data-v="ct"]').click();
  await expect.poll(() => new URL(page.url()).pathname).toContain('/skullbase-ct/');
  await settle(page);
  await expect(page.locator('.model-chips .chip')).toHaveCount(3);
  // the sources page: the registration report and the references with their full texts
  await page.goto('./skullbase/#/sources');
  await expect(page.locator('.page:not([hidden])')).toContainText('Cross-check');
  await expect(page.locator('.page:not([hidden]) a[href*="PMC6171777"]')).toHaveCount(1);
  await page.goto('./skullbase/#/credits');
  await expect(page.locator('.page:not([hidden])')).toContainText('CC BY 4.0');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('skull base (temporal bone): the surgical view opens the Sylvian fissure with the slider, sourced and in the link', async ({ page }) => {
  const g = guard(page);
  await page.goto('./skullbase/#/atlas?g=transsylvian');
  await settle(page);
  await expect(page.locator('.grp-chips[aria-label="Surgical views"] .chip[aria-pressed="true"]')).toHaveText('Pterional transsylvian approach');
  const card = page.locator('.pane:not([hidden]) article.card').last();
  for (const ref of ['Yilmaz 2025', 'Muhammad 2019', 'Srinivasa 2021', 'Wang 2011', 'Imada 2021']) await expect(card).toContainText(ref);
  await expect(card).toContainText('Lifting the frontal lobe');
  await expect(card).toContainText('How the brain is fitted');
  await expect(page.locator('.legend3d')).toContainText('Bone removed');
  await expect(page.locator('.legend3d')).toContainText('Brain');
  // the sliders: a surgical view opens with its shapes full on (the fissure opened, the frontal lobe lifted), in the
  // link and in the brain's morphs
  const slider = page.locator('#sb-m-open');
  await expect(slider).toHaveValue('100');
  await expect.poll(() => new URL(page.url()).hash).toContain('op=100');
  expect(new URL(page.url()).hash).toContain('lf=100');
  await expect(page.locator('.stage')).toHaveScreenshot('skullv3-transsylvian-lifted.png');
  // the largest value a visible mesh gives this named shape
  const morph = (name: string) => page.evaluate((n) => {
    type M = { morphTargetInfluences?: number[]; morphTargetDictionary?: Record<string, number>; visible: boolean };
    const v = (window as unknown as { __atlas: { viewer: { scene: { traverse: (f: (o: M) => void) => void } } } }).__atlas.viewer;
    let m = -1;
    v.scene.traverse((o) => { const i = o.morphTargetDictionary?.[n]; if (o.visible && i !== undefined && o.morphTargetInfluences) m = Math.max(m, o.morphTargetInfluences[i]); });
    return m;
  }, name);
  expect(await morph('open')).toBe(1);
  expect(await morph('lift')).toBe(1);
  // the keys close each again, and the link keeps them closed: the frontal lobe at rest over the opened fissure, then
  // the fissure closed too
  await page.keyboard.press('l');
  await settle(page);
  await expect.poll(() => new URL(page.url()).hash).toContain('lf=0');
  expect(await morph('lift')).toBe(0);
  await expect(page.locator('.stage')).toHaveScreenshot('skullv3-transsylvian-open.png');
  await page.keyboard.press('o');
  await settle(page);
  await expect.poll(() => new URL(page.url()).hash).toContain('op=0');
  await expect(slider).toHaveValue('0');
  expect(await morph('open')).toBe(0);
  // the slider opens it again
  await slider.evaluate((el: HTMLInputElement) => { el.value = '100'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await settle(page);
  await expect.poll(() => new URL(page.url()).hash).toContain('op=100');
  expect(await morph('open')).toBe(1);
  await page.goto('./skullbase/#/atlas?g=arteries&op=60');
  await settle(page);
  expect(new URL(page.url()).hash).not.toContain('op=');
  // the lateral supraorbital view: its own sourced card, the same sliders
  await page.locator('.grp-chips[aria-label="Surgical views"] .chip[data-v="lso"]').click();
  await settle(page);
  await expect(page.locator('.pane:not([hidden]) article.card').last()).toContainText('Cha 2012');
  await expect(page.locator('.pane:not([hidden]) article.card').last()).toContainText('Mosteiro 2026');
  await expect(page.locator('#sb-m-lsoLift')).toHaveCount(1);
  await expect(page.locator('#sb-m-lift')).toHaveCount(0);
  // the interhemispheric view: its own slider (the right hemisphere held off the falx), sourced, in the link
  await page.locator('.grp-chips[aria-label="Surgical views"] .chip[data-v="interhemispheric"]').click();
  await settle(page);
  await expect(page.locator('.pane:not([hidden]) article.card').last()).toContainText('Symss 2014');
  await expect(page.locator('.pane:not([hidden]) article.card').last()).toContainText('accessory (median) artery');
  await expect(page.locator('#sb-m-lift')).toHaveCount(0);
  await page.locator('#sb-m-interhemispheric').evaluate((el: HTMLInputElement) => { el.value = '100'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await settle(page);
  await expect.poll(() => new URL(page.url()).hash).toContain('ih=100');
  expect(await morph('interhemispheric')).toBe(1);
  await expect(page.locator('.stage')).toHaveScreenshot('skullv3-interhemispheric-retracted.png');
  // the telovelar view: the posterior fossa's contents, opened with the tonsils drawn apart; the key closes them
  await page.locator('.grp-chips[aria-label="Surgical views"] .chip[data-v="telovelar"]').click();
  await settle(page);
  await expect(page.locator('.pane:not([hidden]) article.card').last()).toContainText('Longatti 2026');
  await expect(page.locator('.pane:not([hidden]) article.card').last()).toContainText('How the cerebellum and brainstem are fitted');
  await expect(page.locator('.legend3d')).toContainText('Cerebellum and brainstem');
  expect(await morph('telovelar')).toBe(1);
  await page.keyboard.press('t');
  await settle(page);
  await expect.poll(() => new URL(page.url()).hash).toContain('tv=0');
  expect(await morph('telovelar')).toBe(0);
  // the retrosigmoid view: its own sourced card, opened with the right hemisphere drawn back; the key lets it back
  await page.locator('.grp-chips[aria-label="Surgical views"] .chip[data-v="retrosigmoid"]').click();
  await settle(page);
  await expect(page.locator('.pane:not([hidden]) article.card').last()).toContainText('Jian 2021');
  await expect(page.locator('.pane:not([hidden]) article.card').last()).toContainText('Meybodi 2023');
  await expect(page.locator('#sb-m-retrosigmoid')).toHaveCount(1);
  expect(await morph('retrosigmoid')).toBe(1);
  await page.keyboard.press('r');
  await settle(page);
  await expect.poll(() => new URL(page.url()).hash).toContain('rs=0');
  expect(await morph('retrosigmoid')).toBe(0);
  // a cut bone's card says what it is
  await page.goto('./skullbase/#/atlas?g=transsylvian&sel=sb_appr_pterional__removed');
  await settle(page);
  await expect(page.locator('.card.sel')).toContainText('ml, measured on the model');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('skull base: the detailed model (CT) renders, and the Model switch keeps the view', async ({ page }) => {
  const g = guard(page);
  await page.goto('./skullbase-v1/#/atlas?g=arteries');
  await settle(page);
  await expect(page.locator('.model-chips .chip[aria-pressed="true"]')).toHaveText('Skull base v1 (Z-Anatomy)');
  await page.locator('.model-chips .chip[data-v="ct"]').click();
  await settle(page);
  await expect(page).toHaveTitle(/Skull base v2/);
  await expect.poll(() => new URL(page.url()).pathname).toContain('/skullbase-ct/');
  await expect.poll(() => new URL(page.url()).hash).toContain('g=arteries');
  expect(await canvasColours(page)).toBeGreaterThan(40);
  await expect(page.locator('.model-chips .chip[aria-pressed="true"]')).toHaveText('Skull base v2 (CT)');
  // a fitted structure says it is approximate; a CT vessel says where it comes from
  await page.goto('./skullbase-ct/#/atlas?g=nerves&sel=sb_optic_nerve_ii');
  await settle(page);
  await expect(page.locator('.card.sel .schematic-note')).toContainText('Approximate position');
  await page.goto('./skullbase-ct/#/atlas?g=arteries&sel=sb_basilar_artery');
  await settle(page);
  await expect(page.locator('.card.sel')).toContainText('TopBrain');
  await page.goto('./skullbase-ct/#/credits');
  await expect(page.locator('.page:not([hidden])')).toContainText('non-commercial');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('skull base: structure and landmark cards, cut-away and the URL', async ({ page }) => {
  const g = guard(page);
  await page.goto('./skullbase-v1/#/atlas?g=near_hypophysial_fossa');
  await settle(page);
  await page.locator('.sb-item[data-id="sb_basilar_artery"]').click();
  const card = page.locator('.card.sel');
  await expect(card.locator('h2')).toHaveText('Basilar artery');
  await expect(card).toContainText('From Wikipedia (CC BY-SA 3.0)');
  await expect(card.locator('dt', { hasText: 'Near (measured in the model)' })).toBeVisible();
  await page.locator('.sb-item[data-id="lm_tuberculum_sellae"]').click();
  await expect(page.locator('.card.sel h2')).toHaveText('Tuberculum sellae');
  await expect(page.locator('.card.sel')).toContainText('Sphenoid bone');
  // the cut-away is part of the link and survives a reload
  await page.locator('.ptab', { hasText: 'Layers and cut' }).click();
  await page.locator('[data-k="cz-on"]').uncheck();
  await expect.poll(() => new URL(page.url()).hash).toContain('cz=off');
  await settle(page);
  await page.reload();
  await settle(page);
  const st = await page.evaluate(() => (window as unknown as { __atlas: { state(): { grp: string; sel: string; cutAbove: number | null } } }).__atlas.state());
  expect([st.grp, st.sel, st.cutAbove]).toEqual(['near_hypophysial_fossa', 'lm_tuberculum_sellae', null]);
  // sources and credits, without external requests
  await page.goto('./skullbase-v1/#/credits');
  await expect(page.locator('#zanatomy')).toContainText('CC BY-SA');
  await page.goto('./skullbase-v1/#/sources');
  await expect(page.locator('.page:not([hidden]) h1')).toHaveText('Sources');
  // the section menu lists every section
  await page.locator('.section-chip').click();
  await expect(page.locator('.section-menu a.section-item:not(.home)')).toHaveText(['Cortical anatomy', 'White-matter tracts', 'Skull base', 'Brainstem', 'Ventricles', 'Vascular', 'DBS targets', 'Spine', 'Skull base v1', 'Skull base v2', 'Skull base dissection']);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// ---------------------------------------------------------------- brainstem section
// group ids and names as src/brainstem/groups.ts defines them
const BS_GROUPS = [
  { id: 'overview', name: 'Brainstem and cranial nerves' }, { id: 'arteries', name: 'Arteries' },
  { id: 'cn_nuclei', name: 'Cranial nerve nuclei' }, { id: 'arousal', name: 'Ascending arousal network' }, { id: 'tracts', name: 'Tracts and deep nuclei' },
  { id: 'syn_weber', name: 'Weber’s syndrome' }, { id: 'syn_benedikt', name: 'Benedikt’s syndrome' },
  { id: 'syn_millard_gubler', name: 'Millard–Gubler syndrome' }, { id: 'syn_locked_in', name: 'Locked-in syndrome' },
  { id: 'sez_all', name: 'All safe entry zones' }, { id: 'sez_midbrain', name: 'Midbrain' }, { id: 'sez_pons', name: 'Ventral pons' },
  { id: 'sez_floor', name: 'Floor of the fourth ventricle' }, { id: 'sez_medulla', name: 'Medulla' },
];
for (const g of BS_GROUPS) {
  test(`brainstem ${g.id}: renders and matches the visual baseline`, async ({ page }) => {
    const gd = guard(page);
    await page.goto(`./brainstem/#/atlas?g=${g.id}`);
    await settle(page);
    await expect(page.locator('.pane:not([hidden]) .card h2').first()).toHaveText(g.name);
    expect(await canvasColours(page)).toBeGreaterThan(30);
    await expect(page.locator('.stage')).toHaveScreenshot(`brainstem-${g.id}.png`);
    expect(gd.external).toEqual([]);
    expect(gd.errors).toEqual([]);
  });
}

test('brainstem: entry zone and nucleus cards with sources, slices and the URL', async ({ page }) => {
  const g = guard(page);
  await page.goto('./brainstem/#/atlas?g=sez_floor');
  await settle(page);
  await page.locator('.sb-item[data-id="sez_suprafacial"]').click();
  const card = page.locator('.card.sel');
  await expect(card.locator('h2')).toHaveText('Suprafacial triangle');
  await expect(card.locator('dt', { hasText: 'Where it lies' })).toBeVisible();
  await expect(card.locator('dt', { hasText: 'How it is drawn here' })).toBeVisible();
  await expect(card.locator('a.src', { hasText: 'Cavalheiro 2015' }).first()).toHaveAttribute('href', 'https://doi.org/10.1007/s00381-015-2799-y');
  await expect(card).toContainText('Erginoglu 2026');
  // an arousal network nucleus and a cranial nerve nucleus
  await page.goto('./brainstem/#/atlas?g=arousal&sel=bs_aan_lc');
  await settle(page);
  await expect(page.locator('.card.sel')).toContainText('Noradrenergic');
  await page.goto('./brainstem/#/atlas?g=cn_nuclei&sel=bs_n_hypoglossal');
  await settle(page);
  await expect(page.locator('.card.sel')).toContainText('Somatic efferent');
  await expect(page.locator('.card.sel .schematic-note')).toContainText('approximate');
  // a slice and the surface opacity are part of the link and survive a reload
  await page.locator('.ptab', { hasText: 'Layers' }).click();
  await page.locator('[data-layer="cortex"] input[type=range]').fill('0.5');
  await expect.poll(() => decodeURIComponent(new URL(page.url()).hash)).toContain('c1:0.50');
  await page.reload();
  await settle(page);
  const st = await page.evaluate(() => (window as unknown as { __atlas: { state(): { grp: string; sel: string; layers: { cortex: { opacity: number } } } } }).__atlas.state());
  expect([st.grp, st.sel, st.layers.cortex.opacity]).toEqual(['cn_nuclei', 'bs_n_hypoglossal', 0.5]);
  // sources and credits
  await page.goto('./brainstem/#/credits');
  await expect(page.locator('#zanatomy')).toContainText('CC BY-SA');
  await expect(page.locator('#aan')).toContainText('CC0');
  await page.goto('./brainstem/#/sources');
  await expect(page.locator('.page:not([hidden]) h1')).toHaveText('Sources');
  await expect(page.locator('.page:not([hidden])')).toContainText('Rajagopal N');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

/** What the viewer draws of a structure's lines now (Viewer.ts items): each side's visibility, the opacity and the width. */
const drawnLines = (page: Page, id: string) => page.evaluate((x) => {
  type Line = { nodes: Record<string, { visible: boolean }>; mat: { opacity: number; linewidth: number } };
  const it = (window as unknown as { __atlas: { viewer: { items: Map<string, Line> } } }).__atlas.viewer.items.get(x)!;
  return { L: it.nodes.L.visible, R: it.nodes.R.visible, opacity: it.mat.opacity, width: it.mat.linewidth };
}, id);

/** Points of the 3D view where the pointer is on a lesion, with 1 where a click there means the lesion too, else 0. */
const onLesion = (page: Page, id: string) => page.evaluate((x0) => {
  type V = { renderer: { domElement: HTMLElement }; pick(x: number, y: number, lines: boolean): { id: string } | null };
  const v = (window as unknown as { __atlas: { viewer: V } }).__atlas.viewer, r = v.renderer.domElement.getBoundingClientRect(), out: number[][] = [];
  for (let y = r.top + 10; y < r.bottom; y += 20) for (let x = r.left + 10; x < r.right; x += 20) {
    if (document.elementFromPoint(x, y) === v.renderer.domElement && v.pick(x, y, false)?.id === x0) out.push([x, y, v.pick(x, y, true)?.id === x0 ? 1 : 0]);
  }
  return out;
}, id);

test('brainstem syndromes: a lesion on its side, a table whose rows light their structures, all in the link', async ({ page }) => {
  const g = guard(page);
  await page.goto('./brainstem/#/atlas?g=tracts');
  await settle(page);
  await page.getByRole('button', { name: 'Weber’s syndrome', exact: true }).click();
  await expect.poll(() => new URL(page.url()).hash).toContain('g=syn_weber');
  await settle(page);
  const card = page.locator('.bs-syn-card');
  await expect(card.locator('h2')).toHaveText('Weber’s syndrome');
  await expect(card.locator('.schematic-note')).toContainText('not a patient’s lesion');
  await expect(card.locator('a.src', { hasText: 'Ruchalski 2012' }).first()).toHaveAttribute('href', 'https://doi.org/10.1155/2012/258524');
  // drawn on the lesion's side only, the side of each sign in words
  const limbs = card.locator('tr[data-row="limbs"]'), eye = card.locator('tr[data-row="eye"]');
  await expect(limbs.locator('.syn-where')).toHaveText('opposite (right)');
  const open = await drawnLines(page, 'wm_cst');
  expect([open.L, open.R]).toEqual([true, false]);
  // the mouse on a row: its tract thick, the others faded; off it again as before
  await limbs.locator('.syn-what').hover();
  await expect.poll(async () => (await drawnLines(page, 'wm_cst')).width).toBe(3);
  expect((await drawnLines(page, 'wm_cbt')).opacity).toBeLessThan(open.opacity / 2);
  await expect(page.locator('.labels')).toContainText('Corticospinal tract');
  await page.locator('.stage .readout-box').hover();
  await expect.poll(async () => (await drawnLines(page, 'wm_cst')).width).toBe(open.width);
  // the keyboard: the row's button in focus does the same, Enter keeps it, a reload too, Escape lets it go
  await eye.locator('.syn-row').focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(eye.locator('.syn-row')).toBeFocused();
  await expect.poll(async () => (await drawnLines(page, 'wm_cst')).opacity).toBeLessThan(open.opacity / 2);
  await page.keyboard.press('Enter');
  await expect(eye.locator('.syn-row')).toHaveAttribute('aria-pressed', 'true');
  await expect(eye.locator('.syn-row')).toBeFocused();
  await expect.poll(() => new URL(page.url()).hash).toContain('row=eye');
  // Escape releases it although the button keeps the focus; Enter pins it again
  await page.keyboard.press('Escape');
  await expect.poll(() => new URL(page.url()).hash).not.toContain('row=');
  await expect(eye.locator('.syn-row')).toBeFocused();
  await expect.poll(async () => (await drawnLines(page, 'wm_cst')).opacity).toBe(open.opacity);
  await page.keyboard.press('Enter');
  await expect.poll(() => new URL(page.url()).hash).toContain('row=eye');
  await page.reload();
  await settle(page);
  await expect(card.locator('tr[data-row="eye"] .syn-row')).toHaveAttribute('aria-pressed', 'true');
  expect((await drawnLines(page, 'wm_cst')).opacity).toBeLessThan(open.opacity / 2);
  await page.keyboard.press('Escape');
  await expect(card.locator('tr[data-row="eye"] .syn-row')).toHaveAttribute('aria-pressed', 'false');
  expect(new URL(page.url()).hash).not.toContain('row=');
  // where the pointer says "Lesion", a click selects nothing: no tract under it, spared or cut
  const points = await onLesion(page, 'bs_lesion_weber');
  expect(points.length).toBeGreaterThan(20);
  expect(points.filter((p) => !p[2])).toEqual([]);
  const mid = points[Math.floor(points.length / 2)];
  await page.mouse.move(mid[0], mid[1]);
  await expect(page.locator('.stage .tip')).toContainText('Lesion (illustration)');
  await page.mouse.click(mid[0], mid[1]);
  await page.waitForTimeout(200);
  expect(new URL(page.url()).hash).not.toContain('sel=');
  await page.locator('.stage .readout-box').hover();
  // on paper: the side in words, and the whole card, not the part of it the panel shows
  await page.emulateMedia({ media: 'print' });
  await expect(card.getByText('Lesion on the left')).toBeVisible();
  await expect(card.locator('[data-lesion-side="R"]')).toBeHidden();
  expect(await page.locator('.panel').evaluate((p) => p.clientHeight - p.querySelector('.bs-syn-card')!.clientHeight)).toBeGreaterThanOrEqual(0);
  await page.emulateMedia({ media: null });
  // the other side
  await card.getByRole('button', { name: 'Right', exact: true }).click();
  await expect.poll(() => new URL(page.url()).hash).toContain('ls=R');
  await expect(card.locator('tr[data-row="limbs"] .syn-where')).toHaveText('opposite (left)');
  await expect.poll(async () => { const d = await drawnLines(page, 'wm_cst'); return [d.L, d.R]; }).toEqual([false, true]);
  // the legend and the text version name the lesion first, and what it takes
  await expect(page.locator('.legend3d li').first()).toContainText('Lesion (illustration)');
  await page.locator('.skip', { hasText: /text version/i }).first().focus();
  await page.keyboard.press('Enter');
  const text = page.locator('dialog.textview');
  await expect(text.locator('h3').first()).toHaveText('Lesion (1)');
  await expect(text.locator('h3').nth(1)).toHaveText(/^Taken by the lesion, named in the table \(\d+\)$/);
  await expect(text).toContainText('Lesion of Weber’s syndrome: A rounded lesion in the front of the midbrain');
  await text.getByRole('button', { name: 'Close' }).click();
  // how it is drawn: folded, with what the shape cuts
  await openFold(card, 'How it is drawn');
  await expect(card.locator('.syn-cut li')).toHaveCount(6);
  // one lesion across the midline: no side to choose, both sides drawn
  await page.getByRole('button', { name: 'Locked-in syndrome', exact: true }).click();
  await settle(page);
  await expect(card.locator('[data-lesion-side]')).toHaveCount(0);
  await expect(card).toContainText('One lesion across the midline');
  expect(new URL(page.url()).hash).not.toContain('ls=');
  const both = await drawnLines(page, 'wm_cst');
  expect([both.L, both.R]).toEqual([true, true]);
  // (this lesion lies inside the pons's see-through surface, which must not come before it)
  const pons = await onLesion(page, 'bs_lesion_locked_in');
  expect(pons.length).toBeGreaterThan(50);
  expect(pons.filter((p) => !p[2])).toEqual([]);
  // a sign with nothing drawn fades nothing
  await card.locator('tr[data-row="gaze"] .syn-what').hover();
  await page.waitForTimeout(200);
  expect((await drawnLines(page, 'wm_cst')).opacity).toBe(both.opacity);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('brainstem syndromes on a phone: a tap keeps a sign lit, the table fits the sheet @mobile', async ({ page }) => {
  const g = guard(page);
  await page.goto('./brainstem/#/atlas?g=syn_benedikt');
  await settle(page);
  await page.locator('.sheet-handle').click();
  const card = page.locator('.bs-syn-card'), row = card.locator('tr[data-row="tremor"]');
  await row.locator('.syn-row').tap();
  await expect.poll(() => new URL(page.url()).hash).toContain('row=tremor');
  await expect(row.locator('.syn-row')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await drawnLines(page, 'wm_drtt')).width).toBe(3);
  await row.locator('.syn-row').tap();
  await expect(row.locator('.syn-row')).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => (await drawnLines(page, 'wm_drtt')).width).toBeLessThan(3);
  const wide = await card.evaluate((c) => { const t = c.querySelector('.syn-table')!; return [t.scrollWidth - c.clientWidth, document.documentElement.scrollWidth - window.innerWidth]; });
  expect(Math.max(...wide)).toBeLessThanOrEqual(0);
  expect(g.errors).toEqual([]);
});

// ---------------------------------------------------------------- ventricles section
for (const [id, name] of [['ventricles', 'The ventricular system'], ['evd', 'Frontal ventriculostomy']] as const) {
  test(`ventricles ${id}: renders and matches the visual baseline`, async ({ page }) => {
    const gd = guard(page);
    await page.goto(`./ventricles/#/atlas?g=${id}`);
    await settle(page);
    await expect(page.locator('.pane:not([hidden]) .card h2').last()).toHaveText(name);
    expect(await canvasColours(page)).toBeGreaterThan(30);
    await expect(page.locator('.stage')).toHaveScreenshot(`ventricles-${id}.png`);
    expect(gd.external).toEqual([]);
    expect(gd.errors).toEqual([]);
  });
}

test('ventricles: the catheter follows its aim, its result and sources on the card, all in the link', async ({ page }) => {
  const g = guard(page);
  await page.goto('./ventricles/#/atlas?g=evd');
  await settle(page);
  const box = page.locator('.catheter');
  await expect(box).toContainText('On this CT');
  await expect(box).toContainText('Chen 2025');
  // another aim: the result and the published accuracy change, and the link carries it
  await page.locator('.cath-target .chip[data-v="IMC"]').click();
  await settle(page);
  await expect(box).toContainText('Ipsilateral medial canthus');
  await expect(box).toContainText('Park 2020');
  await expect.poll(() => new URL(page.url()).hash).toContain('ct=IMC');
  // T cycles the aim, S the side
  await page.keyboard.press('t');
  await page.keyboard.press('s');
  await settle(page);
  await expect.poll(() => new URL(page.url()).hash).toContain('ct=MAM');
  await expect.poll(() => new URL(page.url()).hash).toContain('cs=L');
  // the catheter is drawn: an overlay object in the scene
  const n = await page.evaluate(() => {
    const v = (window as unknown as { __atlas: { viewer: { scene: { traverse: (f: (o: { userData: { token?: string } }) => void) => void } } } }).__atlas.viewer;
    let k = 0;
    v.scene.traverse((o) => { if (o.userData.token === 'electrode') k++; });
    return k;
  });
  expect(n).toBeGreaterThan(0);
  // a ventricle's card measures it on this CT
  await page.goto('./ventricles/#/atlas?g=ventricles&sel=ve_lateral_ventricle');
  await settle(page);
  await expect(page.locator('.card.sel')).toContainText('Evans’ index');
  await expect(page.locator('.card.sel')).toContainText('Gangal 2026');
  await page.goto('./ventricles/#/sources');
  await expect(page.locator('.page:not([hidden])')).toContainText('Abdala-Vargas NJ');
  await page.goto('./ventricles/#/credits');
  await expect(page.locator('#topbrain')).toContainText('non-commercial');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('ventricles: the endoscope draws its view, moves by key, and the hydrocephalus shape is in the link', async ({ page }) => {
  const g = guard(page);
  await page.goto('./ventricles/#/atlas?g=etv');
  await settle(page);
  const box = page.locator('.card.scope');
  await expect(box).toContainText('Endoscope');
  await expect(box).toContainText('from the outer table');
  expect(await canvasColours(page)).toBeGreaterThan(20);
  // W advances the scope, the arrow keys tilt it; V swaps the views
  const depth = () => page.evaluate(() => (window as unknown as { __atlas: { state(): { scope: { depth: number; ap: number } } } }).__atlas.state().scope);
  const { depth: d0, ap: a0 } = await depth();     // (the scope starts tilted a little back)
  await page.locator('.viewer-host canvas').focus();
  await page.keyboard.press('w');
  await page.keyboard.press('ArrowUp');
  await settle(page);
  expect((await depth()).depth).toBe(d0 + 1);
  expect((await depth()).ap).toBe(a0 + 1);
  await expect.poll(() => decodeURIComponent(new URL(page.url()).hash)).toContain(`ea=${a0 + 1},0`);
  // the hydrocephalus slider: the shape is drawn (a morph weight) and carried by the link
  await page.locator('.hydro input[type=range]').fill('0.5');
  await settle(page);
  await expect.poll(() => new URL(page.url()).hash).toContain('hy=50');
  const w = await page.evaluate(() => {
    const v = (window as unknown as { __atlas: { viewer: { scene: { traverse: (f: (o: { morphTargetDictionary?: Record<string, number>; morphTargetInfluences?: number[] }) => void) => void } } } }).__atlas.viewer;
    let x = 0;
    v.scene.traverse((o) => { const i = o.morphTargetDictionary?.hydrocephalus; if (i !== undefined) x = Math.max(x, o.morphTargetInfluences?.[i] ?? 0); });
    return x;
  });
  expect(w).toBeGreaterThan(0.4);
  await expect(page.locator('.hydro-now')).toContainText('Evans’ index');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// ---------------------------------------------------------------- cortex section
// view ids and names as src/cortex/views.ts defines them
const CTX_VIEWS = [['lateral', 'Lateral'], ['medial', 'Medial'], ['basal', 'Basal'], ['insular', 'Insular']] as const;
for (const [id, name] of CTX_VIEWS) {
  for (const inf of [0, 1]) {
    test(`cortex ${id} view (${inf ? 'inflated' : 'pial'}): renders and matches the visual baseline`, async ({ page }) => {
      const gd = guard(page);
      await page.goto(`./cortex/#/atlas?v=${id}${inf ? '&inf=1' : ''}`);
      await settle(page);
      await expect(page.locator('.pane:not([hidden]) .card h2').first()).toHaveText(`${name} view`);
      expect(await canvasColours(page)).toBeGreaterThan(40);
      await expect(page.locator('.stage')).toHaveScreenshot(`cortex-${id}-${inf ? 'inflated' : 'pial'}.png`);
      expect(gd.external).toEqual([]);
      expect(gd.errors).toEqual([]);
    });
  }
}

test('cortex: the Function selector draws the areas with their sources and keeps them in the link', async ({ page }) => {
  const g = guard(page);
  await page.goto('./cortex/#/atlas?v=lateral');
  await settle(page);
  await page.locator('.fn-chips .chip[data-v="language"]').click();
  await expect.poll(() => new URL(page.url()).hash).toContain('f=language');
  const card = page.locator('.fn-card');
  await expect(card).toContainText('Broca’s area');
  await expect(card).toContainText('Wernicke’s area');
  await expect(card).toContainText('Bulut 2023');
  await expect(page.locator('.legend3d')).toContainText('Broca’s area');
  await page.locator('.fn-chips .chip[data-v="motor"]').click();
  await expect(card).toContainText('Mayka 2006');
  await expect(card.locator('.fn-areas li')).toHaveCount(5);
  await page.locator('.fn-chips .chip[data-v="none"]').click();
  await expect(page.locator('.fn-card')).toHaveCount(0);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('cortex: a syndrome draws its areas on its side, with a sourced card, kept in the link', async ({ page }) => {
  const g = guard(page);
  await page.goto('./cortex/#/atlas?v=lateral&f=language');
  await settle(page);
  // a syndrome replaces the function group, opens on its side, and its card cites its sources
  await page.locator('.syn-chips .chip[data-v="neglect"]').click();
  await expect.poll(() => new URL(page.url()).hash).toContain('syn=neglect');
  expect(new URL(page.url()).hash).not.toContain('f=language');
  await expect(page.locator('.fn-card')).toHaveCount(0);
  const card = page.locator('.syn-card');
  await expect(card.locator('h2')).toHaveText('Hemispatial neglect');
  await expect(card).toContainText('Molenberghs 2012');
  await expect(card).toContainText('On the right hemisphere');
  await expect(page.locator('[data-hemi="R"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.legend3d')).toContainText('Hemispatial neglect: its areas in colour');
  // the areas drawn are listed, and one opens its label card with the syndrome kept
  await expect(page.locator('.sb-list .sb-item')).toHaveCount(6);
  // (the list of what is drawn is a folded part of the card: closed at first)
  await expect(card.getByRole('button', { name: 'Angular gyrus' })).toBeHidden();
  await openFold(card, 'Drawn here');
  await card.getByRole('button', { name: 'Angular gyrus' }).click();
  await expect.poll(() => new URL(page.url()).hash).toContain('sel=ctx_g_pariet_inf_angular');
  expect(new URL(page.url()).hash).toContain('syn=neglect');
  // held over a reload; a field defect opens on the medial surface, the left one shown
  await page.reload();
  await settle(page);
  await expect(page.locator('.syn-card h2')).toHaveText('Hemispatial neglect');
  await page.locator('.syn-chips .chip[data-v="hemianopia"]').click();
  await expect.poll(() => new URL(page.url()).hash).toContain('v=medial');
  await expect(page.locator('.syn-card')).toContainText('either hemisphere (the left is shown)');
  await expect(page.locator('.syn-card a[href*="tracts/#/atlas?sel=wm_or"]')).toHaveText('Optic radiation');
  // limb apraxia draws HMAT's supplementary motor areas (the owner: the premotor areas are the SMA and pre-SMA), from
  // above, where they show beside the parietal areas; in the legend and the card, with HMAT's source
  await page.locator('.syn-chips .chip[data-v="apraxia"]').click();
  await expect(page.locator('[data-preset="axial"]')).toHaveAttribute('data-active', '');
  await expect(page.locator('.legend3d')).toContainText('Supplementary motor area (SMA)');
  await expect(page.locator('.legend3d')).toContainText('Pre-SMA');
  await expect(page.locator('.syn-card .syn-labels')).toContainText('Pre-SMA');
  await expect(page.locator('.syn-card')).toContainText('Mayka 2006');
  // closing the card ends the syndrome
  await page.locator('.syn-card .close').click();
  await expect(page.locator('.syn-card')).toHaveCount(0);
  expect(new URL(page.url()).hash).not.toContain('syn=');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// the module plan's addition 2: surgical regions (glioma surgery); the region ids are written out (the browser tests do not
// import the region data, which imports a JSON manifest)
test('cortex: a surgical region draws its areas see-through with its tracts, a sourced card, a tract card, kept in the link', async ({ page }) => {
  const g = guard(page);
  const atlas = () => page.evaluate(() => {
    const v = (window as unknown as { __atlas: { viewer: { plan: { tracts: Map<string, string>; surfaceOpacity?: number }; items: Map<string, { kind: string; role?: string | null; nodes: Record<string, { visible: boolean } | undefined> }> } } }).__atlas.viewer;
    const tracts = [...v.plan.tracts.keys()];
    return {
      see: v.plan.surfaceOpacity ?? 1,
      tracts: tracts.map((id) => { const it = v.items.get(id); return [id, it ? `${it.kind} ${it.role ?? null} ${Object.values(it.nodes).some((n) => n?.visible)}` : null]; }),
    };
  });
  for (const id of ['sma', 'insula', 'operculum', 'temporal', 'parietal']) {
    await page.goto(`./cortex/#/atlas?r=${id}`);
    await settle(page);
    const a = await atlas();
    expect(a.see, id).toBeLessThan(1);
    expect(a.tracts.length, id).toBeGreaterThan(0);
    // every tract the region names is drawn, as streamlines, on the side shown
    for (const [tid, line] of a.tracts) expect(line, `${id} ${tid}`).toMatch(/^lines (key|alt) true$/);
    await expect(page.locator('.legend3d .sw.line')).toHaveCount(a.tracts.length);
    await expect(page.locator('.region-card dt')).toHaveText(['Mapped there', 'After resection', 'Transient or lasting', 'How firm the evidence is', 'Hemispheric dominance', 'Drawn here']);
    await expect(page.locator('.region-card a.src').first()).toBeVisible();
  }
  // chosen from the chips: the link keeps it, the inflated surface is off (the tracts do not follow it)
  await page.goto('./cortex/#/atlas?v=lateral&inf=1');
  await settle(page);
  await page.locator('.region-chips .chip[data-v="parietal"]').click();
  await expect.poll(() => new URL(page.url()).hash).toContain('r=parietal');
  expect(new URL(page.url()).hash).not.toContain('inf=1');
  await expect(page.locator('[data-inflate="1"]')).toBeDisabled();
  await expect(page.locator('.region-card h2')).toHaveText('Parietal lobe');
  // a tract opens its card, which links to the white-matter section's; held over a reload
  await openFold(page.locator('.region-card'), 'Drawn here');
  await page.locator('.region-card').getByRole('button', { name: 'Arcuate fasciculus' }).click();
  await expect.poll(() => new URL(page.url()).hash).toContain('sel=wm_af');
  await expect(page.locator('.tract-card h2')).toContainText('Arcuate fasciculus');
  await page.reload();
  await settle(page);
  await expect(page.locator('.tract-card a[href*="tracts/#/atlas?sel=wm_af"]')).toBeVisible();
  // a syndrome ends the region
  await page.locator('.syn-chips .chip[data-v="neglect"]').click();
  await expect(page.locator('.region-card')).toHaveCount(0);
  expect(new URL(page.url()).hash).not.toContain('r=');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('dbs: the STN as one nucleus or as its zones; the Parkinson\'s view without the PPN and the optic tract', async ({ page }) => {
  const g = guard(page);
  await page.goto('./dbs/#/atlas?i=pd');
  await settle(page);
  await expect(page.locator('.legend3d')).not.toContainText('Pedunculopontine');
  await expect(page.locator('.legend3d')).not.toContainText('Optic tract');
  // the whole nucleus by default
  await expect(page.locator('.legend3d')).toContainText('Subthalamic nucleus');
  await expect(page.locator('.legend3d')).not.toContainText('STN, sensorimotor zone');
  await page.locator('.stn-chips .chip[data-v="zones"]').click();
  await expect.poll(() => new URL(page.url()).hash).toContain('stn=z');
  await expect(page.locator('.legend3d')).toContainText('STN, sensorimotor zone');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('cortex: label cards, lobes, surface switch and the URL', async ({ page }) => {
  const g = guard(page);
  await page.goto('./cortex/#/atlas?v=lateral');
  await settle(page);
  await page.locator('.sb-item[data-id="ctx_g_precentral"]').click();
  const card = page.locator('.card.sel');
  await expect(card.locator('h2')).toHaveText('Precentral gyrus');
  await expect(card).toContainText('From Wikipedia (CC BY-SA 3.0)');
  await expect(card.locator('dt', { hasText: 'Borders (measured)' })).toBeVisible();
  await expect(card.locator('dt', { hasText: 'DBS section’s cortical areas (measured)' })).toBeVisible();
  // a border link opens the neighbour's card
  await openFold(card, 'Borders (measured)');
  await card.getByRole('button', { name: 'Central sulcus', exact: true }).click();
  await expect(page.locator('.card.sel h2')).toHaveText('Central sulcus');
  // lobe filter narrows the list
  await page.locator('.lobe-chips .chip[data-v="insula"]').click();
  await expect(page.locator('.sb-list .sb-item')).toHaveCount(5);
  // inflated surface and atlas colours are part of the link and survive a reload
  await page.locator('[data-inflate="1"]').click();
  await page.locator('.ptab', { hasText: 'Display' }).click();
  await page.locator('input[name=ctxcol][value=atlas]').check();
  await expect.poll(() => new URL(page.url()).hash).toContain('inf=1');
  await settle(page);
  await page.reload();
  await settle(page);
  const st = await page.evaluate(() => (window as unknown as { __atlas: { state(): { lobe: string; inflate: number; colour: string } } }).__atlas.state());
  expect([st.lobe, st.inflate, st.colour]).toEqual(['insula', 1, 'atlas']);
  // the medial wall has its own card; sources and credits load without external requests
  await page.goto('./cortex/#/atlas?v=medial&sel=ctx_medial_wall');
  await settle(page);
  await expect(page.locator('.card.sel h2')).toHaveText('Medial wall');
  await page.goto('./cortex/#/credits');
  await expect(page.locator('#destrieux')).toContainText('FreeSurfer');
  await page.goto('./cortex/#/sources');
  await expect(page.locator('.page:not([hidden]) h1')).toHaveText('Sources');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// ---------------------------------------------------------------- spine section
for (const [name, hash] of [['lumbar', 'r=lumbar&c=posteriorOblique'], ['lumbar-l4', 'r=lumbar&lv=L4&c=lateral'], ['lumbar-lesion', 'r=lumbar&lv=L4&les=L4-L5.paracentral.L&c=posteriorOblique'], ['lumbar-screw', 'r=lumbar&lv=L4&scr=tt~L~15.8~0~45~6.5~0~0&c=lateral'], ['thoracic', 'r=thoracic&c=posteriorOblique'], ['thoracic-t6', 'r=thoracic&lv=T6&c=lateral'], ['thoracic-approach', 'r=thoracic&lv=T8&ap=ctv.L&c=posteriorOblique'], ['cervical', 'r=cervical&c=lateral'], ['cervical-c5', 'r=cervical&lv=C5&c=coronal&ly=b1:0.30,d1,n1,v1,o0'], ['thoracic-screw', 'r=thoracic&lv=T8&scr=st~L~12.3~0~45~4.5~0~0&c=lateral'], ['cervical-screw', 'r=cervical&lv=C5&scr=mg~L~-25~51.7~20~3.5~0~0&c=lateral&ly=b1,d1,n1,v1,o0'], ['cervical-acdf', 'r=cervical&lv=C5&c=-98.8,283.3,475,-9.9,39,445&ly=b1,d1,n1,v1,o1:0.60&ap=acdf.L'], ['cervical-transarticular', 'r=cervical&lv=C2&scr=ta~L~10~67.3~42~3.5~0~0&c=lateral'], ['ccj', 'r=ccj&c=lateral&cm=mcrae']] as const) {
  test(`spine ${name}: renders and matches the visual baseline`, async ({ page }) => {
    const gd = guard(page);
    await page.goto(`./spine/#/atlas?${hash}`);
    await settle(page);
    expect(await canvasColours(page)).toBeGreaterThan(40);
    await expect(page.locator('.stage')).toHaveScreenshot(`spine-${name}.png`);
    expect(gd.external).toEqual([]);
    expect(gd.errors).toEqual([]);
  });
}

test('spine: craniocervical junction — its own CT, the measurements on its midsagittal CT, the link', async ({ page }) => {
  const g = guard(page);
  await page.goto('./spine/#/atlas?r=cervical');
  await settle(page);
  await page.locator('.grp-chips .chip[data-v="ccj"]').click();
  await expect.poll(() => new URL(page.url()).hash).toContain('r=ccj');
  await expect(page.locator('.level-chips')).toHaveCount(0);
  await expect(page.locator('.card.ccj')).toContainText('Measurements in the midsagittal plane');
  await expect(page).toHaveTitle(/Craniocervical junction/);
  // no measurement picked: the image has no lines; picking one draws it, gives its value and Fidan's normal values
  await expect(page.locator('.ccj-img line')).toHaveCount(0);
  await page.locator('.ccj-measures .chip', { hasText: 'BDI' }).click();
  await expect.poll(() => new URL(page.url()).hash).toContain('cm=bdi');
  await expect(page.locator('.ccj-img line')).toHaveCount(1);
  await expect(page.locator('.ccj-sel')).toContainText('On this CT:');
  await expect(page.locator('.ccj-sel')).toContainText('Fidan 2026');
  expect(await page.locator('.ccj-img img').evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  await page.locator('.ccj-measures .chip', { hasText: 'Clivus' }).click();
  await expect(page.locator('.ccj-img line')).toHaveCount(2);
  // back to a spine region: the junction's measurement leaves the link
  await page.locator('.grp-chips .chip[data-v="cervical"]').click();
  await expect.poll(() => new URL(page.url()).hash).not.toContain('cm=');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('spine: craniocervical junction — its C1 and C2 roots: listed, their cards with the folded parts, no artery, no screw and no drilling', async ({ page }) => {
  const g = guard(page);
  await page.goto('./spine/#/atlas?r=ccj');
  await settle(page);
  // the two roots are listed with the view's structures; no vessel is (no vertebral artery is drawn in this view)
  const c1 = page.locator('.sb-item[data-id="sp_ccj_root_c1"]'), c2 = page.locator('.sb-item[data-id="sp_ccj_root_c2"]');
  await expect(c1).toHaveText('C1 nerve root (junction CT)');
  await expect(c2).toHaveText('C2 nerve root (junction CT)');
  await expect(page.locator('.sb-item[data-id="sp_vertebral_artery"]')).toHaveCount(0);
  await expect(page.locator('.list-head', { hasText: 'Nerve roots (schematic) (2)' })).toBeVisible();
  await expect(page.getByText('no vertebral artery is drawn in this view').first()).toBeVisible();
  // the view has no levels: neither the virtual screw nor the drilling is offered
  await expect(page.locator('.level-chips')).toHaveCount(0);
  await expect(page.locator('.screw-panel')).toHaveCount(0);
  await expect(page.locator('.drill-panel')).toHaveCount(0);
  // the C1 root's card: the nerve's course open, how it is drawn here and what was measured folded
  await c1.click();
  const card = page.locator('.card.sel');
  await expect(card.locator('h2')).toHaveText('C1 nerve root (junction CT)');
  await expect(card.locator('.schematic-note')).toBeVisible();
  await expect(card).toContainText('suboccipital nerve');
  await expect(card).toContainText('Lake 2018');
  await expect(card).not.toContainText('Take-off');
  await expect(card).not.toContainText('Moreno 2021');
  await openFold(card, 'How it is drawn here');
  await expect(card.locator('[data-fold-body="how-drawn"]')).toBeVisible();
  await expect(card.locator('[data-fold-body="how-drawn"]')).toContainText('between the occipital bone above and the atlas’s posterior arch below');
  await expect(card.locator('[data-fold-body="how-drawn"]')).toContainText('No vertebral artery is drawn in this view, so the groove is found on the bone alone');
  await expect(card.locator('[data-fold-body="how-drawn"]')).not.toContainText('2.5 mm higher');
  await openFold(card, 'Measured on this CT');
  await expect(card.locator('[data-fold-body="measured"]')).toBeVisible();
  await expect(card.locator('[data-fold-body="measured"]')).toContainText('from the occipital bone above');
  await expect(card.locator('[data-fold-body="measured"]')).toContainText('Singla 2023');
  await expect(card.locator('[data-fold-body="measured"]')).not.toContainText('artery’s,');
  await openFold(card, 'Geometry');
  await expect(card.locator('[data-fold-body="geometry"]')).toContainText('is not drawn in this view');
  await expect.poll(() => new URL(page.url()).hash).toContain('sel=sp_ccj_root_c1');
  // the C2 root's card, by its link
  await page.goto('./spine/#/atlas?r=ccj&sel=sp_ccj_root_c2');
  await settle(page);
  await expect(card.locator('h2')).toHaveText('C2 nerve root (junction CT)');
  await expect(card).toContainText('behind the lateral atlantoaxial joint');
  await expect(card).toContainText('Janjua 2017');
  await expect(card).toContainText('Li C 2025');
  await expect(card).not.toContainText('the screw tool does not measure the distance to them');
  await openFold(card, 'How it is drawn here');
  await expect(card.locator('[data-fold-body="how-drawn"]')).toContainText('Lian 2024');
  await expect(card.locator('[data-fold-body="how-drawn"]')).toContainText('the ventral ramus, the muscle and the vertebral artery are not drawn in this view');
  await openFold(card, 'Measured on this CT');
  await expect(card.locator('[data-fold-body="measured"]')).toContainText('No vertebral artery is drawn in this view');
  await expect(card.locator('[data-fold-body="measured"]')).not.toContainText('from the schematic artery');
  // a link that asks for a level, a screw and drilling here gets none of them
  await page.goto('./spine/#/atlas?r=ccj&lv=C1&scr=c1lm~L~15~0~28~3.5~0~0&dr=1');
  await settle(page);
  await expect(page.locator('.screw-panel')).toHaveCount(0);
  await expect(page.locator('.drill-panel')).toHaveCount(0);
  await expect(page.locator('.card.ccj')).toContainText('Measurements in the midsagittal plane');
  // the cervical C1 root's card points here for the root's exit
  await page.goto('./spine/#/atlas?r=cervical&lv=C1&sel=sp_root_c1');
  await settle(page);
  await openFold(card, 'How it is drawn here');
  await expect(card.locator('[data-fold-body="how-drawn"]')).toContainText('the craniocervical view, from another CT that reaches the occipital bone, shows it');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('spine: thoracic region — levels, the root and the rib-head note on the level card', async ({ page }) => {
  const g = guard(page);
  await page.goto('./spine/#/atlas?r=lumbar');
  await settle(page);
  await page.locator('.grp-chips .chip[data-v="thoracic"]').click();
  await expect(page.locator('.level-chips .chip')).toHaveCount(13);
  await page.locator('.level-chips .chip[data-v="T6"]').click();
  const card = page.locator('.card.sel');
  await expect(card.locator('h2')).toHaveText('T6');
  await expect(card).toContainText('Gkasdaris 2016');
  await expect(card).toContainText('Wang 2021');
  await card.getByRole('button', { name: 'T6 nerve root', exact: true }).click();
  await expect(page.locator('.card.sel .schematic-note')).toBeVisible();
  await expect.poll(() => new URL(page.url()).hash).toContain('r=thoracic');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('spine: virtual screw — start position, breach grade, cut, and a link that survives a reload', async ({ page }) => {
  const g = guard(page);
  await page.goto('./spine/#/atlas?r=lumbar&lv=L4');
  await settle(page);
  const card = page.locator('.card.sel');
  // measured pedicles beside the published values
  await expect(card.locator('.morph')).toContainText('regional means');
  // the virtual screw sits in a box of its own under the level chips, closed at first
  const box = page.locator('.screw-panel');
  await expect(box).not.toHaveAttribute('open', '');
  await box.locator('summary').click();
  await box.locator('.screw-tech .chip[data-v="tt"]').click();
  await expect(box.locator('.screw-readout .grade')).toHaveText('A');
  await expect(box.locator('.screw-readout')).toContainText('No breach of the pedicle wall');
  // turned far medially the screw enters the canal
  await box.locator('#screw-medial').fill('40');
  await expect(box.locator('.screw-readout .grade')).toHaveText('E');
  await expect(box.locator('.screw-readout')).toContainText('Medial breach');
  // it stays when a structure is picked, and when the level's own vertebra is clicked
  await page.locator('.sb-item[data-id="sp_dural_sac"]').click();
  await expect(page.locator('.card.sel h2')).toContainText('Dural sac');
  await expect(box.locator('.screw-readout .grade')).toHaveText('E');
  await page.locator('.sb-item[data-id="sp_l4"]').click();
  await expect(page.locator('.card.sel h2')).toHaveText('L4');
  await expect(box.locator('.screw-readout .grade')).toHaveText('E');
  await box.locator('.screw-cut').click();
  await expect.poll(() => new URL(page.url()).hash).toContain('x=s');
  await expect.poll(() => decodeURIComponent(new URL(page.url()).hash)).toContain('scr=tt~L~40~');
  await settle(page);
  await page.reload();
  await settle(page);
  await expect(page.locator('.screw-panel .screw-readout .grade')).toHaveText('E');
  await expect(page.locator('#screw-medial')).toHaveValue('40');
  // S1 offers the tricortical screw only; changing level clears the screw
  await page.locator('.level-chips .chip[data-v="S1"]').click();
  await expect(page.locator('.screw-tech .chip')).toHaveText(['None', 'S1 tricortical']);
  await expect.poll(() => new URL(page.url()).hash).not.toContain('scr=');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// C1 and C2 have no intervertebral foramen: each is drawn by its own rule and has its own card text; the rule of the
// roots below (Moreno 2021) is not shown for them
test('spine: the C1 and C2 roots — the C1 level card lists both, each root’s card says how it is drawn, and the C1 lateral mass note says the C2 root is not measured to', async ({ page }) => {
  const g = guard(page);
  await page.goto('./spine/#/atlas?r=cervical&lv=C1');
  await settle(page);
  const card = page.locator('.card.sel');
  await expect(card.locator('h2')).toHaveText('C1');
  await expect(card).toContainText('Roots at C1');
  await expect(card.getByRole('button', { name: 'C1 nerve root', exact: true })).toBeVisible();
  await expect(card.getByRole('button', { name: 'C2 nerve root', exact: true })).toBeVisible();
  await expect(card).toContainText('between the occipital bone and the atlas');
  await expect(card).not.toContainText('Moreno 2021');
  // the C2 root's card: its course and ganglion open, how it is drawn and what was measured folded
  await card.getByRole('button', { name: 'C2 nerve root', exact: true }).click();
  await expect(card.locator('h2')).toHaveText('C2 nerve root');
  await expect(card.locator('.schematic-note')).toBeVisible();
  await expect(card).toContainText('behind the lateral atlantoaxial joint');
  await expect(card).toContainText('Janjua 2017');
  await expect(card).toContainText('Li C 2025');
  await expect(card).toContainText('the screw tool does not measure the distance to them');
  await expect(card).not.toContainText('Moreno 2021');
  await openFold(card, 'How it is drawn here');
  await expect(card.locator('[data-fold-body="how-drawn"]')).toBeVisible();
  await expect(card.locator('[data-fold-body="how-drawn"]')).toContainText('Lian 2024');
  await expect(card.locator('[data-fold-body="how-drawn"]')).toContainText('the ventral ramus and the muscle are not drawn');
  await openFold(card, 'Measured on this CT');
  await expect(card.locator('[data-fold-body="measured"]')).toContainText('from the schematic artery');
  await expect.poll(() => new URL(page.url()).hash).toContain('sel=sp_root_c2');
  // the C1 root's card, by its link
  await page.goto('./spine/#/atlas?r=cervical&lv=C1&sel=sp_root_c1');
  await settle(page);
  await expect(card.locator('h2')).toHaveText('C1 nerve root');
  await expect(card).toContainText('suboccipital nerve');
  await expect(card).toContainText('Lake 2018');
  await openFold(card, 'How it is drawn here');
  await expect(card.locator('[data-fold-body="how-drawn"]')).toContainText('running sideways in the groove');
  await expect(card.locator('[data-fold-body="how-drawn"]')).toContainText('the artery is drawn 2.5 mm higher over the groove');
  // the C2 level card names the C2 root above the axis and keeps C3 as the root that leaves below it
  await page.goto('./spine/#/atlas?r=cervical&lv=C2');
  await settle(page);
  await expect(card.locator('h2')).toHaveText('C2');
  await expect(card.getByRole('button', { name: 'C2 nerve root', exact: true })).toBeVisible();
  await expect(card).toContainText('Exiting: C3 nerve root');
  await expect(card).toContainText('Each root from C3 to C7');
  // the vertebral artery's card: the C1 nerve between the artery above and the arch below
  await page.goto('./spine/#/atlas?r=cervical&sel=sp_vertebral_artery');
  await settle(page);
  await expect(card).toContainText('between the artery above and the arch below');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('spine: cervical region — the C8 rule, the foramina transversaria, the vertebral artery and the neck layers', async ({ page }) => {
  const g = guard(page);
  await page.goto('./spine/#/atlas?r=lumbar');
  await settle(page);
  // the neck's layers are offered only where they are drawn
  await page.getByRole('tab', { name: 'Layers and cut' }).click();
  await expect(page.locator('.layer[data-layer="vessels"]')).toBeHidden();
  await page.getByRole('tab', { name: 'Anatomy' }).click();
  await page.locator('.grp-chips .chip[data-v="cervical"]').click();
  await expect(page.locator('.level-chips .chip')).toHaveCount(8);
  await page.locator('.level-chips .chip[data-v="C7"]').click();
  const card = page.locator('.card.sel');
  await expect(card.locator('h2')).toHaveText('C7');
  await expect(card.getByRole('button', { name: 'C8 nerve root', exact: true })).toBeVisible();
  await expect(card).toContainText('Moreno 2021');
  await expect(card).toContainText('Foramina transversaria (measured)');
  await openFold(card, 'Foramina transversaria (measured)');
  await card.getByRole('button', { name: 'Vertebral artery', exact: true }).click();
  await expect(page.locator('.card.sel h2')).toHaveText('Vertebral artery');
  await expect(page.locator('.card.sel .schematic-note')).toBeVisible();
  await expect(page.locator('.card.sel')).toContainText('Tudose 2023');
  await page.getByRole('tab', { name: 'Layers and cut' }).click();
  await expect(page.locator('.layer[data-layer="vessels"]')).toBeVisible();
  // the neck starts hidden; its layer can be turned on
  await expect(page.locator('.layer[data-layer="viscera"] input[type=checkbox]')).not.toBeChecked();
  await page.getByRole('tab', { name: 'Anatomy' }).click();
  await expect.poll(() => new URL(page.url()).hash).toContain('r=cervical');
  // lateral mass screws at C3-C6 (no pedicle-screw grade), a pedicle screw at C7
  await page.locator('.level-chips .chip[data-v="C5"]').click();
  await page.locator('.screw-panel summary').click();   // stays open from level to level
  await expect(page.locator('.screw-tech .chip')).toHaveText(['None', 'Lateral mass screw (Magerl)']);
  await page.locator('.screw-tech .chip[data-v="mg"]').click();
  await expect(page.locator('.screw-readout')).toContainText(/bicortical|Within the lateral mass|breach/);
  await expect(page.locator('.screw-readout .grade')).toHaveCount(0);
  await expect(page.locator('.screw-panel')).toContainText('Joaquim 2018');
  // C1-C2: the atlas's lateral mass screw; the axis's pedicle, pars, translaminar and the transarticular screws
  await page.locator('.level-chips .chip[data-v="C1"]').click();
  await expect(page.locator('.screw-tech .chip')).toHaveText(['None', 'C1 lateral mass']);
  await page.locator('.level-chips .chip[data-v="C2"]').click();
  await expect(page.locator('.screw-tech .chip')).toHaveText(['None', 'C2 pedicle', 'C2 pars', 'C2 translaminar', 'C1–C2 transarticular', 'Odontoid (anterior)']);
  // the odontoid screw: one midline screw (no side), from the front, through the dens's apex
  await page.locator('.screw-tech .chip', { hasText: 'Odontoid' }).click();
  await expect(page.locator('.screw-side')).toHaveCount(0);
  await expect(page.locator('#screw-medial + output')).toHaveText('midline');
  await expect(page.locator('.screw-readout')).toContainText('Through the far cortex');
  await expect(page.locator('.screw-readout')).toContainText('(bicortical)');
  await expect(page.locator('.screw-panel')).toContainText('Sung 2018');
  await page.locator('.screw-tech .chip', { hasText: 'None' }).click();
  await expect(page.locator('.card.sel')).toContainText('High-riding vertebral artery?');
  await expect(page.locator('.card.sel')).toContainText('Kucherina 2026');
  await expect(page.locator('.card.sel a[href="../skullbase/"]')).toBeVisible();
  await page.locator('.screw-tech .chip[data-v="ta"]').click();
  await expect(page.locator('.screw-readout')).toContainText(/axis and atlas|breach/);
  await expect(page.locator('.screw-readout .grade')).toHaveCount(0);
  await page.locator('.screw-tech .chip[data-v="c2p"]').click();
  await expect(page.locator('.screw-readout .grade')).toHaveText(/[AB]/);
  await page.locator('.level-chips .chip[data-v="C7"]').click();
  await expect(page.locator('.screw-tech .chip')).toHaveText(['None', 'C7 pedicle screw']);
  await page.locator('.screw-tech .chip[data-v="cp"]').click();
  await expect(page.locator('.screw-readout .grade')).toHaveText(/[AB]/);
  await expect(page.locator('.card.sel .morph').first()).toContainText('studies');
  // the anterior approach turns the neck's layers on and keeps its side in the link
  await page.locator('.level-chips .chip[data-v="C5"]').click();
  await page.locator('.acdf-chips .chip[data-v="R"]').click();
  await expect(page.locator('.card.sel')).toContainText('Hasan 2025');
  await expect.poll(() => new URL(page.url()).hash).toContain('ap=acdf.R');
  await page.getByRole('tab', { name: 'Layers and cut' }).click();
  await expect(page.locator('.layer[data-layer="viscera"] input[type=checkbox]')).toBeChecked();
  await page.getByRole('tab', { name: 'Anatomy' }).click();
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('spine: clicking a vertebra picks its level, as the level chips do', async ({ page }) => {
  const g = guard(page);
  await page.goto('./spine/#/atlas?r=thoracic');
  await settle(page);
  await expect(page.locator('.screw-panel')).toHaveCount(0);
  const cam = () => page.evaluate(() => { const v = (window as any).__atlas.viewer; return [v.camera.position.toArray(), v.controls.target.toArray()].flat().map((x: number) => Math.round(x)); });
  const before = await cam();
  await page.locator('.sb-item[data-id="sp_t6"]').click();
  await expect.poll(() => new URL(page.url()).hash).toContain('lv=T6');
  await settle(page);
  expect(await cam()).toEqual(before);   // the camera stays where it was
  await expect(page.locator('.card.sel h2')).toHaveText('T6');
  await expect(page.locator('.level-chips .chip[data-v="T6"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.screw-panel')).toHaveCount(1);
  // the vertebra's own card is one click away
  await page.locator('.card.sel').getByRole('button', { name: 'T6 vertebra', exact: true }).click();
  await expect(page.locator('.card.sel h2')).toHaveText('T6 vertebra');
  await expect(page.locator('.screw-panel')).toHaveCount(1);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('spine: thoracic screw and dorsal approach — published values, start screw, approach card and link', async ({ page }) => {
  const g = guard(page);
  await page.goto('./spine/#/atlas?r=thoracic&lv=T8');
  await settle(page);
  const card = page.locator('.card.sel');
  await expect(card.locator('.morph').first()).toContainText('studies');
  const box = page.locator('.screw-panel');
  await box.locator('summary').click();
  await expect(box.locator('.screw-tech .chip')).toHaveText(['None', 'Pedicle screw']);
  await box.locator('.screw-tech .chip[data-v="st"]').click();
  await expect(box.locator('.screw-readout .grade')).toHaveText(/[AB]/);
  await expect(box.locator('.screw-readout')).toContainText('of the pedicle’s measured width');
  await card.locator('.approach-chips .chip[data-v="ctv"]').click();
  await expect(card.locator('.exposure caption')).toContainText('T7–T10');
  await expect(card.locator('.exposure tr.cur th')).toHaveText('Costotransversectomy');
  await expect(card).toContainText('Taterra 2019');
  await card.locator('.approach-side .chip[data-v="R"]').click();
  await expect.poll(() => new URL(page.url()).hash).toContain('ap=ctv.R');
  await settle(page);
  await page.reload();
  await settle(page);
  await expect(page.locator('.card.sel .approach-side .chip[aria-pressed="true"]')).toHaveText('Right');
  await expect(page.locator('.screw-panel .screw-readout .grade')).toHaveText(/[AB]/);
  // another level clears both
  await page.locator('.level-chips .chip[data-v="T9"]').click();
  await expect.poll(() => new URL(page.url()).hash).not.toContain('ap=');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('spine: lesion-to-root tool picks the root, its function and a link that survives a reload', async ({ page }) => {
  const g = guard(page);
  await page.goto('./spine/#/atlas?r=lumbar&lv=L4');
  await settle(page);
  const card = page.locator('.card.sel');
  await card.locator('.lesion-kind .chip[data-v="paracentral"]').click();
  await expect(card.locator('.lesion-result')).toContainText('L5 nerve root (traversing), left');
  await expect(card).toContainText('Long toe extensors');
  await expect(card.locator('.body-chart .bc-dot.on')).toHaveCount(1);
  await card.locator('.lesion-kind .chip[data-v="foraminal"]').click();
  await card.locator('.lesion-side .chip[data-v="R"]').click();
  await expect(card.locator('.lesion-result')).toContainText('L4 nerve root (exiting), right');
  await expect(card).toContainText('Ankle dorsiflexors');
  await expect.poll(() => new URL(page.url()).hash).toContain('les=L4-L5.foraminal.R');
  await settle(page);
  await page.reload();
  await settle(page);
  await expect(page.locator('.card.sel .lesion-result')).toContainText('L4 nerve root (exiting), right');
  // changing level clears the lesion
  await page.locator('.level-chips .chip[data-v="L3"]').click();
  await expect(page.locator('.card.sel .lesion-result')).toHaveCount(0);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('spine: level card with measurements, schematic roots labelled, the URL', async ({ page }) => {
  const g = guard(page);
  await page.goto('./spine/#/atlas?r=lumbar');
  await settle(page);
  await page.locator('.level-chips .chip[data-v="L4"]').click();
  const card = page.locator('.card.sel');
  await expect(card.locator('h2')).toHaveText('L4');
  await expect(card.locator('dt', { hasText: 'Foramen L4-L5 (measured)' })).toBeVisible();
  await expect(card).toContainText('Hwang 2019');
  // every schematic element says so on its card
  await card.getByRole('button', { name: 'L4 nerve root', exact: true }).click();
  await expect(page.locator('.card.sel h2')).toHaveText('L4 nerve root');
  await expect(page.locator('.card.sel .schematic-note')).toBeVisible();
  // the selection and level survive a reload
  await expect.poll(() => new URL(page.url()).hash).toContain('lv=L4');
  await settle(page);
  await page.reload();
  await settle(page);
  const st = await page.evaluate(() => (window as unknown as { __atlas: { state(): { level: string; sel: string } } }).__atlas.state());
  expect([st.level, st.sel]).toEqual(['L4', 'sp_root_l4']);
  await page.goto('./spine/#/credits');
  await expect(page.locator('#verse')).toContainText('CC BY-SA 4.0');
  await page.goto('./spine/#/sources');
  await expect(page.locator('.page:not([hidden]) h1')).toHaveText('Sources');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});
