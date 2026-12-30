import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openFold } from './fold';
import { HERNIATION_SHELVED } from '../../src/skullbase/herniation-text';

/**
 * Regression tests for the fixes that followed the audit of November 2026 (audit/README.md on the audit branch). Each
 * test names the finding it guards. No picture comparisons here: they run the same on every platform.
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

/** How long the panel may take to come to rest after a selection: it is moved to the card frame by frame, for a second
 * at most, from the next frame on. Longer in CI, where a frame can be seconds away (playwright.config.ts). */
const SETTLED = process.env.CI ? 20_000 : 6_000;

/** How far the selected card's heading lies below the top of the panel's pane, in px (negative: cut off above it). */
async function headingBelowPaneTop(page: Page): Promise<number> {
  const [c, p] = await Promise.all([page.locator('.panel .card.sel h2').boundingBox(), page.locator('.panel .pane:not([hidden])').boundingBox()]);
  return c && p ? Math.round(c.y - p.y) : -999;
}

/** The card's heading comes to rest just under the pane's top, neither cut off above it nor still on its way, and is
 * still there a second later (a heading on its way past is under the top for a moment too). */
async function expectCardAtTop(page: Page, what: string) {
  const measured = `${what}: the heading's distance below the pane's top, in px`;
  const there = async () => {
    const dy = await headingBelowPaneTop(page);
    expect(dy, measured).toBeGreaterThanOrEqual(0);
    expect(dy, measured).toBeLessThan(80);
  };
  await expect(there).toPass({ timeout: SETTLED });
  await page.waitForTimeout(1000);
  await there();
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

// E-001: the level card used the lumbar rule at cervical discs (a foraminal herniation at C5-C6 was said to affect C5)
test('spine: at a cervical disc the level card names the root that leaves there, and the link survives a reload', async ({ page }) => {
  const g = guard(page);
  await open(page, './spine/#/atlas?r=cervical&lv=C5');
  const card = page.locator('.card.sel');
  // no far lateral zone in the neck (the vertebral artery runs there), as in the drilling tool; a central one (E-010)
  await expect(card.locator('.lesion-kind .chip')).toHaveText(['None', 'Central', 'Paracentral', 'Foraminal']);
  await card.locator('.lesion-kind .chip[data-v="foraminal"]').click();
  await expect(card.locator('.lesion-result')).toContainText('C6 nerve root (the root that leaves at this disc), left');
  await card.locator('.lesion-kind .chip[data-v="paracentral"]').click();
  await card.locator('.lesion-side .chip[data-v="R"]').click();
  await expect(card.locator('.lesion-result')).toContainText('C6 nerve root (the root that leaves at this disc), right');
  // the card's own "Root at C5-C6" line names the same root
  await expect(card).toContainText('Exiting: C6 nerve root');
  await expect.poll(() => new URL(page.url()).hash).toContain('les=C5-C6.paracentral.R');
  await settle(page);
  await page.reload();
  await settle(page);
  await expect(page.locator('.card.sel .lesion-result')).toContainText('C6 nerve root (the root that leaves at this disc), right');
  // C8 leaves between C7 and T1
  await open(page, './spine/#/atlas?r=cervical&lv=C7&les=C7-T1.foraminal.L');
  await expect(page.locator('.card.sel .lesion-result')).toContainText('C8 nerve root (the root that leaves at this disc), left');
  // the lumbar rule is unchanged
  await open(page, './spine/#/atlas?r=lumbar&lv=L4&les=L4-L5.foraminal.L');
  await expect(page.locator('.card.sel .lesion-result')).toContainText('L4 nerve root (exiting), left');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// A-014: each indication's circuit explained, with a schematic whose boxes and arrows open what they stand for
test('dbs: the circuit schematics open the structures they stand for', async ({ page }) => {
  const g = guard(page);
  await open(page, './dbs/#/atlas?i=pd');
  const bg = page.locator('.card .circuit[data-circuit="bg"]');
  await expect(bg.locator('h3')).toHaveText('Basal ganglia: direct, indirect and hyperdirect pathways');
  await expect(bg).toContainText('classic rate model of Parkinson’s disease');
  await bg.getByRole('button', { name: 'STN: show Subthalamic nucleus' }).click();
  await expect(page.locator('.card.sel h2')).toContainText('Subthalamic nucleus');
  // an arrow, from the keyboard (a curved arrow's middle is not on its line): the hyperdirect pathway opens the drawn
  // tract, whose card says where it ends
  await page.locator('.card .circuit[data-circuit="bg"]').getByRole('button', { name: /^Hyperdirect pathway: cortex to STN/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.card.sel h2')).toContainText('Hyperdirect pathway');
  await expect(page.locator('.card.sel')).toContainText('ends mostly in the pre-SMA and SMA');
  // a box that is not drawn is no button
  await open(page, './dbs/#/atlas?i=epi');
  const papez = page.locator('.card .circuit[data-circuit="papez"]');
  await expect(papez.locator('.cx-node.undrawn')).toHaveCount(1);
  await expect(papez.locator('.cx-node.undrawn[role="button"]')).toHaveCount(0);
  await papez.getByRole('button', { name: /^Mammillothalamic tract: show/ }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.card.sel h2')).toContainText('Mammillothalamic tract');
  // Holmes tremor: both circuits, the tremor one first; the rate model is Parkinson's alone
  await open(page, './dbs/#/atlas?i=holmes');
  await expect(page.locator('.card .circuit')).toHaveCount(2);
  await expect(page.locator('.card .circuit').first()).toHaveAttribute('data-circuit', 'tremor');
  await expect(page.locator('.card .circuit[data-circuit="bg"]')).not.toContainText('rate model');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// A-012: the regulatory status of each indication, on its card and in one table on the References page
test('dbs: each indication card gives its regulatory status; the References page has them all in one table', async ({ page }) => {
  const g = guard(page);
  await open(page, './dbs/#/atlas?i=et');
  const card = page.locator('article.card', { has: page.locator('h2', { hasText: 'Essential tremor' }) });
  await expect(card.locator('dt', { hasText: 'Regulatory status' })).toBeVisible();
  const items = card.locator('.regulatory > li');
  await expect(items).toHaveCount(2);
  await expect(items.first()).toContainText('Approved since 1997 on one side');
  await expect(items.first()).toContainText('FDA 1997');
  await expect(items.nth(1)).toContainText('Not an approved target: no FDA approval or exemption names it');
  await expect(card).toContainText('Checked 16 November 2026');
  await open(page, './dbs/#/atlas?i=epi');
  const epi = page.locator('article.card', { has: page.locator('h2', { hasText: 'Drug-resistant epilepsy' }) });
  await expect(epi.locator('dd', { hasText: 'Responsive neurostimulation, a different device' })).toBeVisible();
  await epi.getByRole('link', { name: 'References', exact: true }).click();
  await expect(page.locator('#regulatory h2')).toHaveText('Regulatory status of each indication');
  // pd 3, et 2, holmes 1, the dystonias 2 (shared), fhd 2, md 1, tard 1, ts 1, chorea 1, epi 2
  await expect(page.locator('.reg-table tbody tr')).toHaveCount(16);
  await expect(page.locator('.reg-table tbody th', { hasText: 'Generalized dystonia' })).toContainText('Cervical dystonia');
  await expect(page.locator('.reg-table tbody tr', { hasText: 'ANT, both sides' })).toContainText('Approved, 2018');
  await page.locator('.reg-table').getByRole('link', { name: 'Tourette syndrome' }).click();
  await expect(page.locator('article.card h2', { hasText: 'Tourette syndrome' })).toBeVisible();
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// A-013: what stimulation does when current reaches the structures around a target, on the target's card
test('dbs: the STN card lists stimulation side effects and links the drawn landmark each one names', async ({ page }) => {
  const g = guard(page);
  await open(page, './dbs/#/atlas?i=pd&sel=stn');
  const card = page.locator('.card.sel');
  await expect(card.locator('dt', { hasText: 'Stimulation side effects' })).toBeVisible();
  await expect(card.locator('.side-effects')).toContainText('Deviation of one eye and diplopia');
  await expect(card.locator('.side-effects')).toContainText('third-nerve fibres');
  await expect(card.locator('.side-effects')).toContainText('Koeglsperger 2019');
  await card.locator('.side-effects button', { hasText: 'Medial lemniscus' }).first().click();
  await expect(page.locator('.card.sel h2')).toContainText('Medial lemniscus');
  await expect(page.locator('.card.sel')).toContainText('paraesthesiae on the opposite side during STN stimulation');
  // the PSA: Kim 2021's rates
  await open(page, './dbs/#/atlas?i=et&sel=psa');
  await expect(page.locator('.card.sel .side-effects')).toContainText('14% of 93 patients with PSA stimulation');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// E-002, E-005, E-010: a central herniation presses on the cauda equina, not on no root; a root's picture in radiculopathy
test('spine: the level card offers a central herniation and gives each root its picture in radiculopathy', async ({ page }) => {
  const g = guard(page);
  await open(page, './spine/#/atlas?r=lumbar&lv=L4');
  const card = page.locator('.card.sel');
  await expect(card.locator('.lesion-kind .chip')).toHaveText(['None', 'Central', 'Paracentral', 'Foraminal', 'Far lateral']);
  await card.locator('.lesion-kind .chip[data-v="central"]').click();
  await expect(card.locator('.lesion-result')).toContainText('the cauda equina roots in it');
  await expect(card).toContainText('commonest cause of cauda equina syndrome');
  await expect(card.locator('.lesion-side')).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).hash).toContain('les=L4-L5.central.');
  // paracentral: L5, foot drop first, then the worksheet's key muscle; no placeholder
  await card.locator('.lesion-kind .chip[data-v="paracentral"]').click();
  await expect(card.locator('.lesion-result')).toContainText('L5 nerve root (traversing), left');
  await expect(card).toContainText('In radiculopathy');
  await expect(card).toContainText('Ankle dorsiflexion, toe extension');
  await expect(card).toContainText('In the spinal cord injury standard (ISNCSCI)');
  await expect(card).toContainText('Long toe extensors');
  await expect(card).not.toContainText('to be added');
  // the neck: C6 leaves at C5-C6; its reflexes
  await open(page, './spine/#/atlas?r=cervical&lv=C5&les=C5-C6.foraminal.L');
  await expect(page.locator('.card.sel')).toContainText('Biceps, brachioradialis');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// E-002, E-010: the drilling tool's readout
test('spine: the drilled herniation names the cauda equina when central and the exiting root once migrated up past the disc', async ({ page }) => {
  const g = guard(page);
  // (the herniation's panel is in the drilling tool's box, beside the level card)
  const panel = page.locator('.drill-panel');
  await open(page, './spine/#/atlas?r=lumbar&lv=L4&dr=o&hz=central.L.p.8.0');
  await expect(panel).toContainText('presses on the dural sac and the cauda equina roots in it');
  await expect(panel).toContainText('commonest cause of cauda equina syndrome');
  await open(page, './spine/#/atlas?r=lumbar&lv=L4&dr=o&hz=paracentral.L.e.10.8');
  await expect(panel).toContainText('Migrated up past the disc’s upper margin, it can reach the exiting L4 root as well');
  await open(page, './spine/#/atlas?r=lumbar&lv=L4&dr=o&hz=paracentral.L.e.10.-8');
  await expect(panel).toContainText('The herniation');
  await expect(panel).not.toContainText('Migrated up past');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// E-008, E-009: published pedicle values like with like, and which study sets each end of a range
test('spine: published pedicle values are outer measures at C7, and a median with the study at each end in the thoracic spine', async ({ page }) => {
  const g = guard(page);
  await open(page, './spine/#/atlas?r=cervical&lv=C7');
  const c7 = page.locator('.card.sel .morph').first();
  await expect(c7).toContainText('(outer, n = 74)');
  await expect(c7).not.toContainText('screw width');
  await open(page, './spine/#/atlas?r=thoracic&lv=T9');
  const t9 = page.locator('.card.sel .morph').first();
  await expect(t9).toContainText('median');
  await expect(t9).toContainText('0.9° (Chaynes et al.)');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// E-012 to E-018 (the owner's choices of 16 November 2026): what a thoracic herniation compresses, published chords, C5
// palsy by operation, abbreviations written out, and a Sources page that says what each link and each reference is
test('spine: thoracic herniation statement, published chords, C5 palsy by operation; Sources names each link and each abstract-only reference', async ({ page }) => {
  const g = guard(page);
  await open(page, './spine/#/atlas?r=thoracic&lv=T9');
  const t9 = page.locator('.card.sel');
  await expect(t9).toContainText('Disc herniation at T9-T10');
  await expect(t9).toContainText('in the Dural sac (spinal canal contents); one further out can reach the root that leaves at this disc, T9 (linked above).');
  await expect(t9).toContainText('71% had myelopathy and 64% radiculopathy');
  await expect(t9.locator('.morph').first()).toContainText('screw path length 45.4 ± 5.1 mm (MRI, 168 vertebrae)');
  await expect(t9).toContainText('do not read the measured chord as a screw length');
  // the chord is measured as the two studies measure theirs (17 November 2026): in the axial plane, with how much it
  // changes a little lower and higher in the pedicle
  await expect(t9.locator('.morph').first()).toContainText('Chord in the axial plane');
  await expect(t9.locator('.chord-band')).toContainText(/for lines up to 2 mm below and above its centre it runs from \d+(\.\d)? to \d+(\.\d)? mm on the left and from \d+(\.\d)? to \d+(\.\d)? mm on the right/);
  await open(page, './spine/#/atlas?r=lumbar&lv=L3');
  const l3 = page.locator('.card.sel .morph').first();
  await expect(l3).toContainText('50.9 ± 2.9 mm (CT, n = 300)');
  await expect(l3).toContainText('Chord in the axial plane');
  await expect(l3).not.toContainText('entry to anterior cortex');
  await expect(page.locator('.card.sel .chord-band')).toHaveCount(1);
  await expect(page.locator('.card.sel')).toContainText('it is not the length along the fitted axis');
  // the neck: ACDF written out in the heading; C5 palsy by operation once a side is picked
  await open(page, './spine/#/atlas?r=cervical&lv=C5');
  const c5 = page.locator('.card.sel');
  await expect(c5).toContainText('Anterior approach to the C5-C6 disc (as for an anterior cervical discectomy and fusion, ACDF)');
  await c5.locator('.acdf-chips .chip[data-v="L"]').click();
  await expect(c5).toContainText('4% after anterior decompression and fusion, against 6% after laminoplasty and 10% after laminectomy and fusion');
  await expect(c5).not.toContainText('C5 palsy 4.6–10%');
  // Sources: a PDF and two web pages are not called DOI; abstract-only references say so; no uncited Zindrick 1987
  await open(page, './spine/#/sources');
  const refs = page.locator('.refs li');
  await expect(refs.filter({ hasText: 'ISNCSCI) worksheet' }).locator('a')).toHaveText('PDF');
  await expect(refs.filter({ hasText: 'C2 pedicle screw insertion' }).locator('a')).toHaveText('Web page');
  await expect(refs.filter({ hasText: 'C2 pars screw insertion' }).locator('a')).toHaveText('Web page');
  await expect(refs.filter({ hasText: 'Checked against its abstract: the full text is not open access.' })).toHaveCount(11);
  await expect(refs.filter({ hasText: 'Zindrick' })).toHaveCount(0);
  await expect(page.locator('.page:not([hidden])')).toContainText('A reference that could be checked only against its abstract, or in another way, says so after its citation.');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// C-019 (the owner's choices of 16 November 2026): what each triangle holds, on its card and in the view's text; the
// limit of the far lateral approach's condylar drilling
for (const section of ['skullbase', 'skullbase-v1']) {
  test(`${section}: a triangle’s card and the cavernous sinus view say what the triangle holds; the far lateral text names the hypoglossal canal`, async ({ page }) => {
    const g = guard(page);
    const id = `${section === 'skullbase' ? 'tb' : 'sb'}_triangle_inferior`;
    await open(page, `./${section}/#/atlas?g=cavernous&sel=${id}`);
    const card = page.locator('.card.sel');
    await expect(card.locator('h2')).toContainText('Inferior (Parkinson\'s) triangle');
    await expect(card).toContainText('Contents');
    await expect(card).toContainText('generally holds the origin of the meningohypophyseal trunk and the cavernous part of the abducens nerve');
    await expect(card).toContainText('endonasally the inferolateral trunk and the abducens nerve');
    await expect(card).toContainText('Chavez-Herrera 2023');
    await expect(card).not.toContainText('Z-Anatomy ships no definition');
    // a posterior triangle: contents, no routes
    await open(page, `./${section}/#/atlas?g=cavernous&sel=${id.replace('inferior', 'posterolateral')}`);
    await expect(page.locator('.card.sel')).toContainText('Drilling it exposes the horizontal petrous carotid, for proximal control');
    await expect(page.locator('.card.sel')).not.toContainText('by route');
    // the view's own text
    await open(page, `./${section}/#/atlas?g=cavernous`);
    const pane = page.locator('.panel .pane:not([hidden])');
    await expect(pane).toContainText('What each triangle holds');
    await expect(pane).toContainText('The anterior triangles by route');
    await expect(pane).toContainText('The inferolateral (lateral) triangle holds the porus trigeminus');
    await open(page, `./${section}/#/atlas?g=far_lateral`);
    await expect(pane).toContainText('The hypoglossal canal is the anterior limit of the condylar drilling.');
    expect(g.external).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

// D-009 (the owner's choices of 16 November 2026): the ETV Success Score as a table, Frazier's point with its marker,
// the third ventricle's other walls and the temporal horn's, and whom Chen's percentages come from
test('ventricles: the ETV Success Score table, Frazier’s point, the third ventricle’s other walls and Chen’s cohort', async ({ page }) => {
  const g = guard(page);
  const pane = page.locator('.panel .pane:not([hidden])');
  await open(page, './ventricles/#/atlas?g=etv');
  const score = pane.locator('.etv-score');
  await expect(score.locator('caption')).toHaveText('ETV Success Score: add one line from each block');
  await expect(score.locator('tbody')).toHaveCount(3);
  await expect(score.locator('tbody tr')).toHaveCount(10);
  await expect(score.locator('tbody').nth(0).locator('tr').last()).toContainText('10 years or more');
  await expect(score.locator('tbody').nth(0).locator('tr').last().locator('td').last()).toHaveText('50');
  await expect(score).toContainText('618 ventriculostomies in children at 12 centres');
  await expect(score).toContainText('The largest sum the table allows is 90.');
  await expect(score).toContainText('not a calculator');
  // the access view: Frazier's point described, and marked on the catheter's side with the inion
  await open(page, './ventricles/#/atlas?g=evd');
  await expect(pane).toContainText('Another way in: Frazier’s point');
  await expect(pane).toContainText('about 6 cm above the inion and 3–4 cm from the midline');
  await expect(pane).toContainText('Keen’s point, above and behind the ear, is not marked');
  await expect(pane.locator('.catheter')).toContainText('Chen’s 206 CTs were of patients older than 16');
  const marked = () => page.evaluate(() => (window as unknown as { __atlas: { viewer: { currentPlan(): { markers: { targetId: string }[] } } } }).__atlas.viewer.currentPlan().markers.map((m) => m.targetId));
  expect(await marked()).toEqual(expect.arrayContaining(['lm_inion', 'lm_frazier_r']));
  await pane.locator('.cath-side .chip[data-v="L"]').click();
  await expect.poll(marked).toEqual(expect.arrayContaining(['lm_inion', 'lm_frazier_l']));
  // with all labels on, the skull's landmarks are named on screen
  await open(page, './ventricles/#/atlas?g=evd&lb=a');
  await expect(page.locator('.labels .mlabel', { hasText: 'Frazier\'s point' })).toHaveCount(1);
  await expect(page.locator('.labels .mlabel', { hasText: 'Inion' })).toHaveCount(1);
  // the anatomy view: the walls
  await open(page, './ventricles/#/atlas?g=ventricles');
  await expect(pane).toContainText('The third ventricle’s roof and other walls');
  await expect(pane).toContainText('Posterior wall, from above down: the habenular commissure');
  await expect(pane).toContainText('Temporal horn: its roof and lateral wall are formed by the tapetum');
  // Sources: the original score paper says it was checked against its abstract
  await open(page, './ventricles/#/sources');
  await expect(page.locator('.refs li', { hasText: 'Kulkarni AV' })).toContainText('Checked against its abstract: the full text is not open access.');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// the endoscope's A and P badges started shown, and only the endoscope's own block in the page's update hid them: in
// the views without an endoscope they sat at the stage's top-left corner (found in the MacBook's retaken baselines of
// 7 December, ventricles-ventricles and ventricles-evd)
test('ventricles: the endoscope’s A and P badges show in no view without an endoscope', async ({ page }) => {
  const g = guard(page);
  const shown = () => page.locator('.stage .endo-dir:not([hidden])');
  for (const id of ['ventricles', 'evd']) {
    await open(page, `./ventricles/#/atlas?g=${id}`);
    await expect(page.locator('.stage .endo-dir')).toHaveCount(2);
    await expect(shown(), id).toHaveCount(0);
  }
  // and from the endoscope's view to one without, by its chip: hidden again
  await open(page, './ventricles/#/atlas?g=etv');
  await page.locator('.grp-chips .chip[data-v="ventricles"]').first().click();
  await settle(page);
  await expect.poll(() => new URL(page.url()).hash).toContain('g=ventricles');
  await expect(shown()).toHaveCount(0);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// D-010 (the owner's choices of 16 November 2026): what is known of aneurysms and AVMs that have not bled, on the
// Grading page; the supplementary grade's own paper beside the later series
test('vascular: the Grading page gives ISUIA and PHASES for unruptured aneurysms, ARUBA and the natural history for unruptured AVMs', async ({ page }) => {
  const g = guard(page);
  await page.goto('about:blank');
  await page.goto('./vascular/#/grading');
  const pg = page.locator('.page.grading');
  await expect(pg.locator('h2')).toHaveText(['Aneurysmal subarachnoid haemorrhage', 'Unruptured aneurysms', 'Arteriovenous malformations', 'Dural arteriovenous fistulas']);
  const isuia = pg.locator('#isuia');
  await expect(isuia.locator('tbody tr')).toHaveCount(4);
  await expect(isuia.locator('tbody tr').nth(1)).toContainText('7–12 mm');
  await expect(isuia.locator('tbody tr').nth(1).locator('td')).toHaveText(['2.6 %', '14.5 %']);
  await expect(isuia).toContainText('PHASES pooled 8382 people from six prospective cohorts');
  const aruba = pg.locator('#aruba');
  await expect(aruba.locator('h3')).toContainText('Unruptured AVMs: treated or watched (the ARUBA trial)');
  await expect(aruba.locator('tbody tr').first()).toContainText('35 of 114 (30.7 %)');
  await expect(aruba).toContainText('5 were treated by neurosurgery alone');
  await expect(aruba).toContainText('it does not say whether an AVM that has not bled should be treated');
  await expect(aruba).toContainText('1.3 % of those unruptured when found');
  // the supplemented grade: the original series beside Helsinki's
  await expect(pg.locator('#supp-grades thead th')).toHaveText(['Supplemented grade', 'Unchanged or improved after surgery, the original series†', 'Favourable outcome after surgery, Helsinki*']);
  await expect(pg.locator('#supp-grades tbody tr').nth(4)).toContainText('73 % (51 of 70)');
  await expect(pg.locator('#supp-points')).toContainText('Lawton 2010');
  // Sources: what was read of each new reference
  await page.goto('./vascular/#/sources');
  await expect(page.locator('.refs li', { hasText: 'Wiebers DO' })).toContainText('Checked against its abstract: the full text is not open access.');
  await expect(page.locator('.refs li', { hasText: 'A supplementary grading scale' })).not.toContainText('Checked against');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

/** Which sides of a structure's mesh are drawn now (the viewer's own nodes, by their names L and R). */
async function drawnSides(page: Page, id: string): Promise<Record<string, boolean> | null> {
  return page.evaluate((sid) => {
    const v = (window as unknown as { __atlas: { viewer: { items: Map<string, { nodes: Record<string, { visible: boolean } | undefined> }> } } }).__atlas.viewer;
    const it = v.items.get(sid);
    return it ? Object.fromEntries(Object.entries(it.nodes).filter(([, n]) => n).map(([k, n]) => [k, n!.visible])) : null;
  }, id);
}

// MB-01: the left-sided lesions were stored in a node named R, so "Left" hid them and "Right" drew them beside the brain
test('vascular: a lesion on the left is drawn with Left and hidden with Right', async ({ page }) => {
  const g = guard(page);
  for (const [grp, part] of [['avm3', 'va_avm3__nidus'], ['avm3', 'va_avm3__feeders'], ['avm3', 'va_avm3__drainers']] as const) {
    await open(page, `./vascular/#/atlas?g=${grp}&h=L`);
    expect(await drawnSides(page, part), `${part} with Left`).toEqual({ L: true });
    await page.locator('[data-hemi="R"]').click();
    await settle(page);
    expect(await drawnSides(page, part), `${part} with Right`).toEqual({ L: false });
  }
  // a lesion on the right, the other way round
  await open(page, './vascular/#/atlas?g=avm1&h=R');
  expect(await drawnSides(page, 'va_avm1__nidus')).toEqual({ R: true });
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// D-001: the AVM outcome columns hold Hafez 2019's "unchanged or improved" counts, not Modified Rankin Scale 0-2
test('vascular: the grading tables name the outcome their numbers are', async ({ page }) => {
  const g = guard(page);
  await page.goto('./vascular/#/grading');
  await page.waitForSelector('body[data-ready="1"]', { timeout: 30_000 });
  const text = await page.locator('main').innerText();
  expect(text).toContain('Modified Rankin Scale score unchanged or improved after surgery');
  expect(text).toContain('85 % (40 of 47)');
  expect(text).not.toMatch(/Rankin Scale 0.2/);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// B-001, B-002, B-004, B-015: a label named occipital coloured parietal; definition texts wrong or about a neighbour
test('cortex: cards name their own lobe first, say what a text is about and list a correction', async ({ page }) => {
  const g = guard(page);
  await open(page, './cortex/#/atlas?v=posterior&sel=ctx_g_occipital_sup');
  const card = page.locator('.card.sel');
  await expect(card.locator('.eyebrow')).toHaveText(/Gyrus · Occipital lobe \/ Parietal lobe/i);
  await expect(card).toContainText('Shown with the occipital lobe, as its Destrieux name places it.');
  await open(page, './cortex/#/atlas?v=lateral&sel=ctx_g_pariet_inf_angular');
  // the text as shown is the corrected one; what it said before is only in the note under it
  const shown = card.locator('dd p').first();
  await expect(shown).toContainText('lying in the posterior part of the inferior parietal lobule');
  await expect(shown).not.toContainText('anterolateral');
  // (two corrections since the audit's B-016: the first is this one)
  await expect(card.locator('.def-edit').first()).toContainText('Corrected here');
  await expect(card.locator('.def-edit').first()).toContainText('Destrieux et al. 2010');
  await expect(card.locator('.def-edit').nth(1)).toContainText('is left out');
  await open(page, './cortex/#/atlas?v=inferior&sel=ctx_s_orbital_med_olfact');
  await expect(card.locator('dt').first()).toHaveText('About the olfactory tract, which lies just below this sulcus');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// B-014: a label and a lobe Z-Anatomy ships no text for have one written from Destrieux 2010; the cingulate cortex's
// card heads its text as the limbic lobe's
test('cortex: texts written from Destrieux 2010 where Z-Anatomy ships none; the limbic lobe’s text headed so', async ({ page }) => {
  const g = guard(page);
  await open(page, './cortex/#/atlas?v=lateral&sel=ctx_lat_fis_post');
  const card = page.locator('.card.sel');
  await expect(card).toContainText('curves upwards into the inferior parietal lobule');
  await expect(card.locator('.def-own')).toContainText('Written for this atlas from Destrieux et al. 2010');
  await expect(card.locator('.def-own a.src')).toHaveText('Destrieux 2010');
  await expect(card.locator('dd p').first()).toHaveText(/^The posterior segment of the lateral sulcus begins/);
  await open(page, './cortex/#/atlas?v=medial&lobe=occipital');
  const lobe = page.locator('.panel .pane:not([hidden]) .card', { has: page.locator('.eyebrow', { hasText: 'Lobe' }) });
  await expect(lobe).toContainText('The occipital lobe is limited by sulci only in part');
  await expect(lobe.locator('.def-own')).toContainText('Destrieux et al. 2010');
  await open(page, './cortex/#/atlas?v=medial&lobe=cingulate');
  await expect(lobe.locator('dt').first()).toHaveText('About the limbic lobe');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// P1-06: the cranial floor listed four nerves twice. C-002: v1 and v2 listed the atlas's "Lateral mass" on the occipital bone
test('skull base: the cranial floor lists each nerve once; no landmark of the atlas on the occipital bone', async ({ page }) => {
  const g = guard(page);
  await open(page, './skullbase/#/atlas?g=floor');
  const panel = await page.locator('.panel').innerText();
  for (const name of ['Chorda tympani', 'Greater petrosal nerve']) expect(panel.split(name).length - 1, name).toBe(1);
  // (the meatus's contents as one label are no longer drawn: VII and VIII run through it, December 2026)
  expect(panel).not.toContain('Nerves in the internal acoustic meatus');
  for (const model of ['skullbase-v1', 'skullbase-ct']) {
    await open(page, `./${model}/#/atlas?g=bone_occipital_bone`);
    const text = await page.locator('.panel').innerText();
    expect(text, model).toContain('Occipital condyle');
    expect(text, model).not.toContain('Lateral mass');
  }
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// A-005: the axial-signs card said the brainstem "is represented by the PPN", which no Parkinson's view draws
test('dbs: the axial-signs note does not point to a nucleus the view leaves out', async ({ page }) => {
  const g = guard(page);
  await open(page, './dbs/#/atlas?i=pd&s=pd-axial');
  const panel = await page.locator('.panel').innerText();
  expect(panel).toContain('the brainstem side is not drawn in this view');
  expect(panel).not.toMatch(/PPN|pedunculopontine/i);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// P1-01, UI-05: every section downloaded its whole mesh catalogue (the skull base 207 files) before drawing anything
test('loading: a view downloads the meshes it draws, not the catalogue, and the next view loads its own', async ({ page }) => {
  const g = guard(page);
  const glbs = new Set<string>();
  page.on('request', (r) => { if (new URL(r.url()).pathname.endsWith('.glb')) glbs.add(new URL(r.url()).pathname); });
  await open(page, './skullbase/');
  const first = glbs.size;
  // the cranial floor: its bones, nerves and ear, about 40 files of the model's 200 and more
  expect(first).toBeGreaterThan(20);
  expect(first).toBeLessThan(70);
  for (const part of ['tb_facial_nerve_vii', 'tb_chorda_tympani']) expect(await drawnSides(page, part), part).not.toBeNull();
  // a view with other structures fetches them when it is opened, and is complete when the viewer is idle again
  await page.locator('.panel .chip', { hasText: 'Arteries' }).first().click();
  await settle(page);
  expect(glbs.size).toBeGreaterThan(first);
  await expect(page.locator('.status')).toBeHidden();
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// P1-02, UI-06: a mesh that failed to load was left out without a word, and was not tried again
test('loading: a structure that cannot be loaded is named in a notice that stays, and Retry loads it', async ({ page }) => {
  let block = true;
  await page.route('**/assets/meshes/stn_motor.glb*', (route) => (block ? route.abort() : route.continue()));
  // (the STN's zones asked for: the whole nucleus is the default)
  await open(page, './dbs/#/atlas?i=pd&stn=z');
  const notice = page.locator('.status-failed');
  await expect(notice).toBeVisible();
  await expect(notice).toContainText('One structure of this view could not be loaded');
  await expect(notice).toHaveAttribute('role', 'alert');
  expect(await drawnSides(page, 'stn_motor')).toBeNull();
  // it stays while the rest of the page goes on working
  await page.locator('[data-hemi="L"]').click();
  await settle(page);
  await expect(notice).toBeVisible();
  // the download works again: Retry fetches the file and the notice goes
  block = false;
  await notice.getByRole('button', { name: 'Retry' }).click();
  await settle(page);
  await expect(notice).toBeHidden();
  await expect(page.locator('.status')).toBeHidden();
  expect(await drawnSides(page, 'stn_motor')).toEqual({ L: true, R: false });
});

/** The camera's position, rounded (the viewer's own camera). */
async function cameraAt(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const c = (window as unknown as { __atlas: { viewer: { camera: { position: { toArray(): number[] } } } } }).__atlas.viewer.camera;
    return c.position.toArray().map((v) => Math.round(v));
  });
}

// UI-02: a click on a structure opened its card thousands of pixels down the panel (3,400 px in the skull base)
test('selection: the card of a clicked structure is brought to the top of the panel', async ({ page }) => {
  const g = guard(page);
  for (const [url, x, y] of [['./skullbase/', 420, 430], ['./cortex/', 400, 400], ['./brainstem/', 430, 420]] as const) {
    await open(page, url);
    await page.mouse.click(x, y);
    const card = page.locator('.panel .card.sel');
    await expect(card, url).toBeVisible();
    // within the pane's visible part, not below the fold
    await expect.poll(async () => {
      const [c, p] = await Promise.all([card.boundingBox(), page.locator('.panel .pane:not([hidden])').boundingBox()]);
      return c && p ? Math.round(c.y - p.y) : -1;
    }, { message: url }).toBeLessThan(40);
    expect((await card.boundingBox())!.y, url).toBeGreaterThan(0);
  }
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// UI-02, a page opened on a link with a selection: the panel is first laid out in the fallback font, and the lists
// above the card change their height when the page's own font arrives (226 px in the skull base, on Linux).
// This test failed now and then in CI (pull request 22, 17 November 2026: the heading never came to rest, 20 s). The
// pane was then scrolled by the browser's smooth scroll and aligned once more 900 ms later; on a slow runner that
// landed inside the smooth scroll, which Chromium did not stop but carried on from the place just set. To see it on a
// fast machine, hold the browsers to one core: `CI=1 taskset -c 0 npx playwright test -g "card from its top"
// --repeat-each 12 --workers 2 --retries 0` failed 5 times in 12 before the fix.
test('selection: a link that opens with a selection shows the card from its top', async ({ page }) => {
  const g = guard(page);
  for (const url of ['./skullbase/#/atlas?g=floor&sel=tb_facial_nerve_vii', './brainstem/#/atlas?g=sez_floor&sel=sez_infrafacial', './cortex/#/atlas?v=lateral&sel=ctx_g_precentral']) {
    await open(page, url);
    await expect(page.locator('.panel .card.sel'), url).toBeVisible();
    await expectCardAtTop(page, url);
  }
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// UI-02, the same when the font arrives after the pane has come to rest (a slow connection). Chromium and Firefox then
// take the pane along with what it shows (scroll anchoring); that is switched off here, as in a browser without it.
test('selection: the card stays at the pane’s top when the page’s font arrives late', async ({ page }) => {
  const g = guard(page);
  await page.addInitScript(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync('.pane { overflow-anchor: none }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  });
  await page.route(/\.woff2?$/, async (route) => { await new Promise((ok) => setTimeout(ok, 2500)); await route.continue(); });
  await open(page, './skullbase/#/atlas?g=floor&sel=tb_facial_nerve_vii');
  await expect(page.locator('.panel .card.sel')).toBeVisible();
  await page.waitForFunction(() => document.fonts.status === 'loaded' && [...document.fonts].some((f) => f.status === 'loaded'));
  await expectCardAtTop(page, 'after the font');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// UI-02 on a phone: the card was below the part of the sheet that shows
test('selection on a phone: a tapped structure’s card shows in the sheet @mobile', async ({ page }) => {
  await open(page, './skullbase/');
  const stage = (await page.locator('.stage').boundingBox())!;
  await page.touchscreen.tap(stage.x + stage.width / 2, stage.y + stage.height * 0.55);
  const card = page.locator('.panel .card.sel');
  await expect(card).toBeVisible();
  const vh = page.viewportSize()!.height;
  await expect.poll(async () => (await card.locator('h2').boundingBox())?.y ?? 9999).toBeLessThan(vh - 30);
});

// UI-03, UI-21: no visible help and no way back to the view's own camera
for (const url of ['./dbs/', './tracts/', './skullbase/', './skullbase-v1/', './skullbase-ct/', './cortex/', './spine/', './brainstem/', './ventricles/', './vascular/']) {
  test(`toolbar (${url}): Reset view puts the camera back, the ? button opens the help with the mouse and touch controls`, async ({ page }) => {
    const g = guard(page);
    await open(page, url);
    const start = await cameraAt(page);
    await page.locator('.toolbar [data-preset]').nth(1).click();
    await settle(page);
    expect(await cameraAt(page)).not.toEqual(start);
    await page.locator('.toolbar [data-reset-view]').click();
    await settle(page);
    expect(await cameraAt(page), 'Reset view').toEqual(start);
    // the key does the same
    await page.locator('.toolbar [data-preset]').nth(1).click();
    await settle(page);
    await page.keyboard.press('0');
    await settle(page);
    expect(await cameraAt(page), 'key 0').toEqual(start);
    const help = page.locator('dialog.help');
    await expect(help).toBeHidden();
    await page.locator('.toolbar .help-btn').click();
    await expect(help).toBeVisible();
    await expect(help).toContainText('Drag to turn the view');
    await expect(help).toContainText('One finger turns the view');
    await help.getByRole('button', { name: 'Close' }).click();
    await expect(help).toBeHidden();
    expect(g.external).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

/** The boxes of the name labels drawn now, and of the page's overlays on the stage (relative to the page). */
async function labelBoxes(page: Page) {
  return page.evaluate(() => {
    const box = (e: Element) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, text: (e.textContent ?? '').trim() }; };
    const stage = document.querySelector('.stage')!;
    return {
      stage: box(stage),
      labels: [...stage.querySelectorAll('.labels > span')].filter((e) => !(e as HTMLElement).hidden).map(box),
      overlays: [...stage.querySelectorAll('.tgroup, .legend-box, .readout-box, .gizmo')].map(box).filter((b) => b.w > 0 && b.h > 0),
    };
  });
}
const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w - 1 && a.x + a.w > b.x + 1 && a.y < b.y + b.h - 1 && a.y + a.h > b.y + 1;

// UI-08: with every name on, labels lay over each other, under the toolbar and the legend, and across the stage's edge
test('labels: with all names on, none overlaps another, lies under an overlay or is cut by the edge', async ({ page }) => {
  const g = guard(page);
  for (const url of ['./skullbase/#/atlas?g=floor&lb=a', './skullbase/#/atlas?g=ear_r&lb=a', './brainstem/#/atlas?lb=a', './dbs/#/atlas?i=pd&lb=a']) {
    await open(page, url);
    const b = await labelBoxes(page);
    expect(b.labels.length, url).toBeGreaterThan(2);
    const clashes: string[] = [];
    b.labels.forEach((l, i) => {
      for (const m of b.labels.slice(i + 1)) if (overlap(l, m)) clashes.push(`${l.text} / ${m.text}`);
      for (const o of b.overlays) if (overlap(l, o)) clashes.push(`${l.text} under an overlay`);
      if (l.x < b.stage.x || l.x + l.w > b.stage.x + b.stage.w || l.y < b.stage.y || l.y + l.h > b.stage.y + b.stage.h) clashes.push(`${l.text} cut by the edge`);
    });
    expect(clashes, url).toEqual([]);
  }
  // the selected structure's name is always drawn
  await open(page, './skullbase/#/atlas?g=floor&lb=a&sel=tb_facial_nerve_vii');
  expect((await labelBoxes(page)).labels.map((l) => l.text)).toContain('Facial nerve (VII)');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// UI-08, UI-01, UI-17, UI-18 on a phone
test('phone: names by tap, rows that show they scroll, targets a finger can hit, a tap beside a marker selects it @mobile', async ({ page }) => {
  await open(page, './skullbase/');
  // names are not all on by default on a phone (44 of them buried the model); a tap names a structure
  await expect(page.locator('.toolbar [data-labels="hover"]')).toHaveAttribute('aria-pressed', 'true');
  expect((await labelBoxes(page)).labels.length).toBe(0);
  // the toolbar scrolls sideways and says so: faded on the right at first, on the left at its end
  const toolbar = page.locator('.toolbar');
  await expect(toolbar).toHaveAttribute('data-more', 'right');
  await toolbar.evaluate((el) => { el.scrollLeft = el.scrollWidth; });
  await expect(toolbar).toHaveAttribute('data-more', 'left');
  await toolbar.evaluate((el) => { el.scrollLeft = 0; });
  // toolbar buttons, the panel's tabs and the sheet's close button are at least 44 px high
  for (const sel of ['.toolbar .tbtn', '.ptab']) {
    const hgt = await page.locator(sel).first().evaluate((e) => e.getBoundingClientRect().height);
    expect(hgt, sel).toBeGreaterThanOrEqual(44);
  }
  // a tap 12 px beside a landmark's dot selects the landmark, not the bone behind it: the dot farthest from its
  // neighbours, tapped on the side away from the nearest one
  const m = await page.evaluate(() => {
    const v = (window as unknown as { __atlas: { viewer: { markerScreen(): { id: string; x: number; y: number }[] } } }).__atlas.viewer;
    const r = document.querySelector('.viewer-host canvas')!.getBoundingClientRect();
    const all = v.markerScreen();
    let best: { id: string; x: number; y: number; d: number } | null = null;
    for (const a of all) {
      if (a.y < 150 || a.y > r.height - 120 || a.x < 40 || a.x > r.width - 60) continue;
      let near = Infinity, nx = 1, ny = 0;
      for (const b of all) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (b !== a && d < near) { near = d; nx = (a.x - b.x) / (d || 1); ny = (a.y - b.y) / (d || 1); } }
      if (!best || near > best.d) best = { id: a.id, x: r.left + a.x + nx * 12, y: r.top + a.y + ny * 12, d: near };
    }
    return best;
  });
  expect(m).not.toBeNull();
  expect(m!.d).toBeGreaterThan(12);   // (the floor's 44 dots lie close on a phone: its nearest neighbour is then 12 px further from the tap)
  await page.touchscreen.tap(m!.x, m!.y);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __atlas: { state(): { sel: string | null } } }).__atlas.state().sel)).toBe(m!.id);
  // and its name is drawn
  await expect.poll(async () => (await labelBoxes(page)).labels.length).toBe(1);
});

// UI-01: the section's page tabs on a phone
// the roadmap's "coordinate readout relative to a chosen landmark": the read-out gives a pointed position from a
// landmark the reader picks (in its card, or in the Layers tab), and a link keeps the choice
test('the position read-out measured from a chosen landmark', async ({ page }) => {
  const g = guard(page);
  await open(page, './skullbase/#/atlas?g=floor&sel=lm_foramen_ovale_r');
  const btn = page.getByRole('button', { name: 'Measure positions from here' });
  await btn.click();
  await expect.poll(() => page.url()).toContain('fr=lm_foramen_ovale_r');
  await expect(page.locator('.from-here')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('select[data-k="from"]')).toHaveValue('lm_foramen_ovale_r');
  // pointing at the skull: the read-out says where from the landmark
  const box = (await page.locator('.viewer-host canvas').boundingBox())!;
  await expect.poll(async () => {
    for (const [fx, fy] of [[0.5, 0.5], [0.45, 0.55], [0.55, 0.45], [0.5, 0.6]]) {
      await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy);
      const t = await page.locator('.readout').innerText();
      if (t.startsWith('From Foramen ovale (right)')) return t;
    }
    return '';
  }).toMatch(/^From Foramen ovale \(right\)\s+[\d.]+ mm (right|left) · [\d.]+ mm (in front|behind) · [\d.]+ mm (above|below) · [\d.]+ mm in a straight line$/);
  // and back to the fossa
  await page.locator('.from-here').click();
  await expect.poll(() => page.url()).not.toContain('fr=');
  // the ventricles: from a link
  await open(page, './ventricles/#/atlas?g=ventricles&fr=lm_bregma');
  await expect(page.locator('select[data-k="from"]')).toHaveValue('lm_bregma');
  // (a link naming no landmark is put right)
  await open(page, './skullbase/#/atlas?g=floor&fr=lm_nothing_here');
  await expect.poll(() => page.url()).not.toContain('fr=');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// UI-22: the skull base and ventricles panels open with 550 to 880 words and up to 145 tab stops; a row of jumps at
// their top leads to each part, and the part takes the focus, so a keyboard user lands there too
async function jumpsWork(page: Page, want: string[]) {
  const pane = page.locator('.panel .pane:not([hidden])');
  const row = pane.locator('nav.jump-row');
  await expect(row).toHaveAttribute('aria-label', 'In this panel');
  expect(await row.getByRole('button').allInnerTexts()).toEqual(want);
  // (the row comes before the panel's first control)
  expect(await pane.evaluate((p) => p.querySelector('button, a[href], input, select')?.closest('nav.jump-row') !== null)).toBe(true);
  for (const label of want) {
    await row.getByRole('button', { name: label, exact: true }).click();
    const at = page.locator(':focus');
    await expect(at).not.toHaveClass(/jump/);
    expect(await at.evaluate((el) => !!el.closest('.panel .pane'))).toBe(true);
    // (its top edge in sight, inside the pane and the window: a card can be far taller than the screen; on a phone the
    // sheet opens to show it)
    await expect.poll(() => at.evaluate((el) => {
      const r = el.getBoundingClientRect(), p = el.closest('.pane')!.getBoundingClientRect();
      return r.top >= p.top - 1 && r.top < Math.min(p.bottom, window.innerHeight) - 10;
    }), { message: label }).toBe(true);
  }
}

test('long panels: a row of jumps to their parts, each taking the focus', async ({ page }) => {
  const g = guard(page);
  await open(page, './skullbase/#/atlas?g=transsylvian');
  await jumpsWork(page, ['Views', 'Opening', 'Shown in this view', 'About this view', 'Model']);
  await open(page, './ventricles/#/atlas?g=ventricles');
  await jumpsWork(page, ['Views', 'Ventricles', 'About this view', 'Shape']);
  // a short panel has no row
  await open(page, './dbs/');
  await expect(page.locator('nav.jump-row')).toHaveCount(0);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('phone: the long panel’s jumps work in the sheet @mobile', async ({ page }) => {
  await open(page, './skullbase/#/atlas?g=transsylvian');
  await expect(page.locator('.panel')).toHaveAttribute('data-sheet', 'peek');
  await jumpsWork(page, ['Views', 'Opening', 'Shown in this view', 'About this view', 'Model']);
  await expect(page.locator('.panel')).toHaveAttribute('data-sheet', 'full');
});

// UI-27: on a phone the notice is "Teaching tool." and its own last sentence, the rest a tap away; it took two to four
// lines of the first screen from the 3D stage. The full text is still there, word for word
test('phone: the notice folded to one line, the full text a tap away @mobile', async ({ page }) => {
  const g = guard(page);
  const sections: [string, RegExp, RegExp][] = [
    ['./skullbase/', /^Teaching tool\. Not for surgical planning\.\s*More$/, /registered into it, the face and brow from a generic model: positions are approximate, to a millimetre or two where the scan shows them\. Individual anatomy varies\. Not for surgical planning\./],
    ['./spine/', /^Teaching tool\. Illustrative, not for surgical planning\.\s*More$/, /pedicle sizes and vessel positions vary between people/],
    ['./vascular/', /^Teaching tool\. For teaching, not for diagnosis or planning\.\s*More$/, /every aneurysm, malformation and fistula is drawn onto them by rule/],
    ['./', /^Teaching tool\. Not for surgical planning\.\s*More$/, /single-patient CT anatomy/],
  ];
  for (const [url, short, full] of sections) {
    await page.goto('about:blank');
    // (the home page has no 3D view to wait for)
    if (url === './') await page.goto(url); else await open(page, url);
    const notice = page.locator('aside.disclaimer[aria-label="Notice"]');
    await expect(notice.locator('.disc-short')).toBeVisible();
    await expect(notice.locator('.disc-full')).toBeHidden();
    expect((await notice.locator('.disc-short').innerText()).trim(), url).toMatch(short);
    const stage = url === './' ? null : page.locator('.stage');
    const folded = stage ? (await stage.boundingBox())!.height : 0;
    const more = notice.getByRole('button', { name: 'More' });
    await expect(more).toHaveAttribute('aria-expanded', 'false');
    await more.click();
    await expect(notice.locator('.disc-full')).toBeVisible();
    await expect(notice.locator('.disc-short')).toBeHidden();
    await expect(notice.locator('.disc-full'), url).toContainText(full);
    // the stage gives the room back when the notice is folded: on the skull base the notice is five lines in full on a phone 375 px wide
    if (stage && url === './skullbase/') await expect.poll(async () => folded - (await stage.boundingBox())!.height).toBeGreaterThan(25);
    const less = notice.getByRole('button', { name: 'Less' });
    await expect(less).toHaveAttribute('aria-expanded', 'true');
    await expect(less).toBeFocused();
    await less.click();
    await expect(notice.locator('.disc-short')).toBeVisible();
    await expect(more).toBeFocused();
  }
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// UI-27: on a desktop the notice is shown whole, with nothing to unfold
test('the notice in full on a desktop', async ({ page }) => {
  await open(page, './skullbase/');
  const notice = page.locator('aside.disclaimer[aria-label="Notice"]');
  await expect(notice.locator('.disc-full')).toBeVisible();
  await expect(notice.locator('.disc-short')).toBeHidden();
  await expect(notice.getByRole('button')).toHaveCount(0);
  await expect(notice).toContainText('Teaching tool. One adult’s CT with another person’s ear');
});

test('phone: the page tabs fade where more lie @mobile', async ({ page }) => {
  await open(page, './dbs/');
  const nav = page.locator('header .nav');
  await expect(nav).toHaveAttribute('data-more', 'right');
  await nav.evaluate((el) => { el.scrollLeft = el.scrollWidth; });
  await expect(nav).toHaveAttribute('data-more', 'left');
});

// UI-04: a click on a structure inside a see-through shell selected the shell (0 of 7 right in the temporal bone view)
test('picking: a click goes through a see-through shell to the structure drawn in it', async ({ page }) => {
  const g = guard(page);
  await open(page, './skullbase/#/atlas?g=ear_r');
  const sel = () => page.evaluate(() => (window as unknown as { __atlas: { state(): { sel: string | null } } }).__atlas.state().sel);
  // the shell is see-through here
  const shell = await page.evaluate(() => {
    const v = (window as unknown as { __atlas: { viewer: { currentPlan(): { looks: Map<string, string> } } } }).__atlas.viewer;
    return [...v.currentPlan().looks].filter(([, l]) => l === 'shell' || l === 'context').map(([id]) => id);
  });
  expect(shell.length).toBeGreaterThan(0);
  let tried = 0;
  for (const id of ['tb_malleus', 'tb_incus', 'tb_tympanic_membrane']) {
    const at = await page.evaluate((sid) => {
      const v = (window as unknown as { __atlas: { viewer: { anchorFor(id: string): { x: number; y: number } | null } } }).__atlas.viewer;
      const a = v.anchorFor(sid);
      const r = document.querySelector('.viewer-host canvas')!.getBoundingClientRect();
      return a ? { x: r.left + a.x, y: r.top + a.y } : null;
    }, id);
    if (!at) continue;
    tried++;
    await page.mouse.click(at.x, at.y);
    await expect.poll(sel, { message: id }).not.toBeNull();
    // what was clicked is a structure drawn solid (the ossicle, or a nerve or landmark in front of it), never the shell
    expect(shell, id).not.toContain(await sel());
    await page.keyboard.press('Escape');
    await expect.poll(sel).toBeNull();
  }
  expect(tried).toBeGreaterThan(1);
  // the shell is still picked where nothing solid lies behind it
  await open(page, './skullbase/#/atlas?g=ear_r');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

/** The camera's distance from the point it looks at, and that point (rounded). */
async function cameraFrame(page: Page): Promise<{ dist: number; tgt: number[] }> {
  return page.evaluate(() => {
    const v = (window as unknown as { __atlas: { viewer: { camera: { position: { distanceTo(p: unknown): number } }; controls: { target: { toArray(): number[] } } } } }).__atlas.viewer;
    return { dist: Math.round(v.camera.position.distanceTo(v.controls.target)), tgt: v.controls.target.toArray().map((x: number) => Math.round(x)) };
  });
}

// UI-09: the 3D view could not be turned, moved or zoomed from the keyboard
test('keyboard: with the 3D view in focus the arrows turn it, Shift with arrows moves it, + and - zoom', async ({ page }) => {
  const g = guard(page);
  await open(page, './skullbase/');
  const canvas = page.locator('.viewer-host canvas');
  await expect(canvas).toHaveAttribute('role', 'application');
  await canvas.focus();
  const p0 = await cameraAt(page), f0 = await cameraFrame(page);
  await page.keyboard.press('ArrowLeft');
  const p1 = await cameraAt(page), f1 = await cameraFrame(page);
  expect(p1).not.toEqual(p0);
  expect(f1).toEqual(f0);                       // turned about the same point, at the same distance
  await page.keyboard.press('ArrowRight');
  expect(await cameraAt(page)).toEqual(p0);
  await page.keyboard.press('+');
  expect((await cameraFrame(page)).dist).toBeLessThan(f0.dist);
  await page.keyboard.press('-');
  expect((await cameraFrame(page)).dist).toBe(f0.dist);
  await page.keyboard.press('Shift+ArrowRight');
  const f2 = await cameraFrame(page);
  expect(f2.tgt).not.toEqual(f0.tgt);
  expect(f2.dist).toBe(f0.dist);
  // 0 puts the view back
  await page.keyboard.press('0');
  await settle(page);
  expect(await cameraAt(page)).toEqual(p0);
  // the link follows the camera
  await page.keyboard.press('ArrowUp');
  await expect.poll(() => new URL(page.url()).hash).toContain('c=');
  // a section's own use of an arrow key comes first: the spine's levels
  await open(page, './spine/#/atlas?r=lumbar&lv=L3');
  await page.locator('.viewer-host canvas').focus();
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => new URL(page.url()).hash).toContain('lv=L4');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// UI-11, UI-12, UI-20: tab stops, the way to the panel, focus after a legend choice, headings and landmarks
test('keyboard and screen readers: one stop for the toolbar, a skip link to the panel, focus kept in the legend, a heading and landmarks', async ({ page }) => {
  const g = guard(page);
  await open(page, './skullbase/');
  // the toolbar is one tab stop; the arrow keys move inside it
  const stops = await page.locator('.toolbar button').evaluateAll((bs) => bs.filter((b) => (b as HTMLButtonElement).tabIndex === 0).length);
  expect(stops).toBe(1);
  const cam0 = await cameraAt(page);
  await page.locator('.toolbar button').first().focus();
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => document.activeElement === document.querySelectorAll('.toolbar button')[1])).toBe(true);
  await page.keyboard.press('End');
  expect(await page.evaluate(() => document.activeElement?.classList.contains('help-btn'))).toBe(true);
  // (and the arrow keys did not turn the view)
  expect(await cameraAt(page)).toEqual(cam0);
  // the second skip link goes to the panel, and leaves the address alone
  const hash = new URL(page.url()).hash;
  await page.locator('a.skip-panel').focus();
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('panel');
  expect(new URL(page.url()).hash).toBe(hash);
  // hiding a legend row with the keyboard keeps focus on that row's button
  const eye = page.locator('.legend-box .eye').nth(1);
  await eye.focus();
  await page.keyboard.press('Enter');
  await settle(page);
  expect(await page.evaluate(() => { const a = document.activeElement; return !!a && a.classList.contains('eye') && [...document.querySelectorAll('.legend-box .eye')].indexOf(a) === 1; })).toBe(true);
  await expect(page.locator('.legend-box .eye').nth(1)).toHaveAttribute('aria-pressed', 'false');
  // one heading for the page, the notice inside a landmark, a live region for the selection
  // (the section's other pages are in the document but not displayed: their headings are not rendered)
  const h1 = await page.locator('h1').evaluateAll((hs) => hs.filter((e) => e.getClientRects().length > 0).map((e) => e.textContent));
  expect(h1).toEqual(['Skull base: 3D atlas']);
  await expect(page.locator('aside[aria-label="Notice"] .disclaimer, aside.disclaimer[aria-label="Notice"]')).toHaveCount(1);
  await page.mouse.click(420, 430);
  await expect(page.locator('#atlas-live')).toContainText('its card is shown in the panel');
  // no empty row headers in the grading tables
  await open(page, './vascular/#/grading');
  const empty = await page.locator('th[scope="row"]').evaluateAll((ths) => ths.filter((t) => !(t.textContent ?? '').trim()).length);
  expect(empty).toBe(0);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// MA-01: the brainstem was fitted to the far wall of the cisterns (about 3 mm too large); the fit is now checked from both sides
test('brainstem: the Sources page reports the fit against the template from both sides', async ({ page }) => {
  const g = guard(page);
  await page.goto('about:blank');
  await page.goto('./brainstem/#/sources');
  await page.waitForSelector('body[data-ready="1"]', { timeout: 30_000 });
  const text = await page.locator('main').innerText();
  expect(text).toContain('Not too large, and on the right wall');
  const own = Number(/(\d+) % of the fitted surface lies within 1 mm of the brainstem’s own tissue–fluid boundary/.exec(text)?.[1]);
  const far = Number(/and (\d+) % within 1 mm of the far wall of a cistern/.exec(text)?.[1]);
  expect(own).toBeGreaterThan(40);
  expect(far).toBeLessThan(15);
  // the arousal network's nuclei (placed independently, in MNI space) lie in the model's tissue, not in its fourth ventricle
  await open(page, './brainstem/#/atlas?g=arousal');
  expect(await drawnSides(page, 'bs_aan_mnr')).not.toBeNull();
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// P2S-09: no Credits page gave the address of the Creative Commons licences it names; dataset addresses were plain text
for (const section of ['tracts', 'cortex', 'brainstem', 'ventricles', 'vascular', 'spine', 'skullbase', 'skullbase-v1', 'skullbase-ct']) {
  test(`credits (${section}): every licence named links to its text, and every address is a link`, async ({ page }) => {
    const g = guard(page);
    await page.goto('about:blank');
    await page.goto(`./${section}/#/credits`);
    await page.waitForSelector('body[data-ready="1"]', { timeout: 30_000 });
    const found = await page.evaluate(() => {
      const el = [...document.querySelectorAll<HTMLElement>('.page')].find((e) => e.getClientRects().length)!;
      const unlinked: string[] = [];
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        if (n.parentElement?.closest('a, h1, h2, h3')) continue;
        for (const m of (n.textContent ?? '').match(/CC[ -]BY(?:-SA)?[ -]\d\.\d(?: Japan)?|CC0 1\.0|https?:\/\/\S+/g) ?? []) unlinked.push(m);
      }
      const links = [...el.querySelectorAll('a')].map((a) => ({ text: a.textContent ?? '', href: a.href }));
      return { unlinked, cc: links.filter((l) => /creativecommons\.org\/(licenses|publicdomain)\//.test(l.href)).map((l) => l.text) };
    });
    expect(found.unlinked).toEqual([]);
    expect(found.cc.length).toBeGreaterThan(0);
    for (const t of found.cc) expect(t).toMatch(/^CC/);
    expect(g.external).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

// A write of the address that fell due just as the reader followed a link put the old view's hash back before the page
// had heard of the change, and the link did nothing. Seen on a slow CI runner: Coordinates never came up after Imaging.
test('a link followed just as the page is about to write its address is not undone', async ({ page }) => {
  const g = guard(page);
  await open(page, './dbs/#/imaging?t=vim');
  await expect(page.locator('.page:not([hidden]) .card h2')).toHaveText('Ventral intermediate nucleus');
  for (const wait of [0, 3, 30, 60]) {
    await page.evaluate((ms) => {
      // another target: the page will write its address in a moment. It is kept busy until that write is due, and
      // the address changes before the write can run
      const chip = [...document.querySelectorAll<HTMLElement>('.page:not([hidden]) .chips .chip')].find((c) => c.getAttribute('aria-pressed') !== 'true')!;
      chip.click();
      const t = performance.now();
      while (performance.now() - t < ms) { /* busy */ }
      location.hash = '#/coords';
    }, wait);
    await expect(page.locator('body'), `link followed ${wait} ms after a change`).toHaveAttribute('data-page', 'coords');
    await expect(page.locator('#acpc')).toBeVisible();
    expect(new URL(page.url()).hash).toMatch(/^#\/coords/);
    await page.evaluate(() => { location.hash = '#/imaging?t=vim'; });
    await expect(page.locator('body')).toHaveAttribute('data-page', 'imaging');
  }
  expect(g.errors).toEqual([]);
});

// P1-04: after the browser restored a lost WebGL context the stage stayed blank until the reader touched it, and
// while the context was lost nothing told the reader
test('loading: a lost WebGL context is announced, and the picture comes back by itself with the context', async ({ page }) => {
  await open(page, './dbs/#/atlas?i=pd');
  /** how many different colours the 3D canvas shows (sampled) */
  const colours = () => page.evaluate(() => {
    const src = document.querySelector<HTMLCanvasElement>('canvas[role="application"]')!;
    const c = document.createElement('canvas');
    c.width = 200; c.height = 150;
    const g = c.getContext('2d')!;
    g.drawImage(src, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    const seen = new Set<number>();
    for (let i = 0; i < d.length; i += 4) seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    return seen.size;
  });
  const before = await colours();
  expect(before).toBeGreaterThan(20);
  type Lose = { loseContext(): void; restoreContext(): void };
  await page.evaluate(() => {
    const a = (window as unknown as { __atlas: { viewer: { renderer: { getContext(): WebGLRenderingContext } } } }).__atlas;
    const w = window as unknown as { __lose: Lose };
    w.__lose = a.viewer.renderer.getContext().getExtension('WEBGL_lose_context') as unknown as Lose;
    w.__lose.loseContext();
  });
  const note = page.locator('.webgl-lost');
  await expect(note).toBeVisible();
  await expect(note).toHaveAttribute('role', 'status');
  await expect(note).toContainText('The 3D view was interrupted');
  // it has not come back after a while: the note offers a reload
  await expect(note.getByRole('button', { name: 'Reload the page' })).toBeVisible({ timeout: 12_000 });
  // the context comes back: the note goes and the picture is drawn again without a touch
  await page.evaluate(() => (window as unknown as { __lose: Lose }).__lose.restoreContext());
  await expect(note).toBeHidden();
  await expect.poll(colours, { timeout: SETTLED }).toBeGreaterThan(20);
});

// P1-05 (the drilling tool): with the bone's file not downloadable the panel said "Loading the bone…" for good
test('loading: the drilling tool says when its bone could not be loaded, and Retry loads it', async ({ page }) => {
  let block = true;
  await page.route('**/assets/spine/drill_*.bin.gz*', (route) => (block ? route.abort() : route.continue()));
  await open(page, './spine/#/atlas?r=cervical&lv=C5&dr=1');
  const failed = page.locator('.drill-failed');
  await expect(failed).toBeVisible();
  await expect(failed).toHaveAttribute('role', 'alert');
  await expect(failed).toContainText('could not be loaded');
  await expect(page.locator('.drill-out')).not.toContainText('Loading the bone');
  block = false;
  await failed.getByRole('button', { name: 'Retry' }).click();
  await expect(failed).toBeHidden();
  await expect(page.locator('.drill-out')).toContainText('Bone removed');
});

// AP-01 to AP-03 (the owner's decisions of 13 November 2026): a surgical view opens with its shapes full on, in the
// direction chosen for it; going from one tumour to another drawn in the same view keeps the camera and the sliders
test('surgical views open opened; from one tumour to another of the same view the camera and the sliders stay', async ({ page }) => {
  const g = guard(page);
  const hash = () => decodeURIComponent(new URL(page.url()).hash);
  const cam = () => hash().match(/[?&]c=([^&]+)/)?.[1] ?? '';
  await open(page, './skullbase/#/atlas?g=far_lateral');
  await expect.poll(cam).toMatch(/^-?\d/);
  // far lateral: steeper from below than before (the camera's direction from its target, in the CT's frame)
  const [x, y, z, tx, ty, tz] = cam().split(',').map(Number);
  const d = [x - tx, y - ty, z - tz], n = Math.hypot(...d);
  expect(d[2] / n).toBeLessThan(-0.7);
  // ... opened with the right tonsil and biventral lobule lifted; the key lets them back
  expect(hash()).toContain('fl=100');
  await page.keyboard.press('f');
  await settle(page);
  await expect.poll(hash).toContain('fl=0');
  // the second slider (the cerebellum drawn back) opens at 0 and works with the first
  expect(hash()).not.toContain('fb=');
  await page.keyboard.press('f');
  await page.keyboard.press('b');
  await settle(page);
  await expect.poll(hash).toContain('fb=100');
  expect(hash()).toContain('fl=100');
  await open(page, './skullbase/#/atlas?g=koos_i');
  await expect.poll(cam).toMatch(/^-?\d/);
  expect(hash()).toContain('rs=100');
  const first = cam();
  for (const v of ['koos_iii', 'koos_iv']) {
    await page.locator(`.grade-chips .chip[data-v="${v}"]`).click();
    await settle(page);
    await expect.poll(hash).toContain(`g=${v}`);
    expect(cam(), v).toBe(first);
  }
  // a slider moved by the reader stays too
  await page.locator('#sb-m-retrosigmoid').evaluate((el: HTMLInputElement) => { el.value = '40'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await settle(page);
  await page.locator('.grade-chips .chip[data-v="koos_ii"]').click();
  await settle(page);
  await expect.poll(hash).toContain('g=koos_ii');
  expect(hash()).toContain('rs=40');
  expect(cam()).toBe(first);
  // the petroclival meningioma, drawn in the same view, opens framed alike
  await open(page, './skullbase/#/atlas?g=meningioma_petroclival');
  await expect.poll(cam).toMatch(/^-?\d/);
  expect(cam()).toBe(first);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// AP-04 (the owner's decision of 13 November 2026): the pterional drills the classic two-thirds of the sphenoid ridge, and
// the pterional and orbitozygomatic views have an anterior clinoidectomy switch, off by default
test('pterional: the anterior clinoidectomy and sphenoid ridge switches, by key and by link', async ({ page }) => {
  const g = guard(page);
  const hash = () => decodeURIComponent(new URL(page.url()).hash);
  await open(page, './skullbase/#/atlas?g=transsylvian');
  const box = page.locator('#sb-m-clinoid');
  await expect(box).toHaveCount(1);
  await expect(box).not.toBeChecked();
  expect(hash()).not.toContain('ac=');
  await expect(page.locator('.pane:not([hidden]) article.card').last()).toContainText('Anterior clinoidectomy');
  await page.keyboard.press('a');
  await settle(page);
  await expect.poll(hash).toContain('ac=100');
  await expect(box).toBeChecked();
  // the clinoid process's own piece is drawn as the bone removed (see-through), not as bone
  const opaque = () => page.evaluate(() => {
    let o = -1;
    (window as unknown as { __atlas: { viewer: { scene: { traverse: (f: (x: { userData?: { id?: string }; material?: { opacity?: number; transparent?: boolean }; visible: boolean }) => void) => void } } } }).__atlas.viewer.scene
      .traverse((x) => { if (x.userData?.id === 'sb_appr_pterional__clinoid' && x.material && x.visible) o = x.material.transparent ? x.material.opacity ?? 1 : 1; });
    return o;
  });
  expect(await opaque()).toBeLessThan(1);
  await box.uncheck();
  await settle(page);
  await expect.poll(hash).not.toContain('ac=');
  expect(await opaque()).toBe(1);
  // the sphenoid ridge opens drilled (its piece see-through); the key puts it back, intact, and the link says so
  const ridge = page.locator('#sb-m-ridge');
  await expect(ridge).toBeChecked();
  // (the drilling takes the side wall below the opening too, and the switch and the craniotomy's own card say so: the
  // owner's wording, 29 December 2026; Z-Anatomy's model does not take it, below)
  await expect(page.locator('#sb-m-ridge-note')).toContainText('and the opening’s edge where the ridge starts and the side wall below the opening down to the middle fossa floor (');
  await expect(page.locator('#sb-m-ridge-note')).toContainText('Off, that bone is drawn back, the ridge and the side wall intact.');
  const ridgeOpacity = () => page.evaluate(() => {
    let o = -1;
    (window as unknown as { __atlas: { viewer: { scene: { traverse: (f: (x: { userData?: { id?: string }; material?: { opacity?: number; transparent?: boolean }; visible: boolean }) => void) => void } } } }).__atlas.viewer.scene
      .traverse((x) => { if (x.userData?.id === 'sb_appr_pterional__ridge' && x.material && x.visible) o = x.material.transparent ? x.material.opacity ?? 1 : 1; });
    return o;
  });
  expect(await ridgeOpacity()).toBeLessThan(1);
  // (the page's keys are not taken while a form field has the focus, as the checkbox just used has)
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('d');
  await settle(page);
  await expect.poll(hash).toContain('sr=0');
  await expect(ridge).not.toBeChecked();
  expect(await ridgeOpacity()).toBe(1);
  await open(page, './skullbase-v1/#/atlas?g=transsylvian');
  await expect(page.locator('#sb-m-ridge-note')).toContainText('Off, that bone is drawn back, the ridge intact.');
  await expect(page.locator('#sb-m-ridge-note')).not.toContainText('side wall');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// AP-08 (the owner's choices of 17 November 2026): what a surgical view's text names and its opening reaches is drawn in
// it, on both models (Z-Anatomy draws the posterior cerebral artery whole)
test('skull base: the surgical views draw what their texts name beyond the opening', async ({ page }) => {
  const g = guard(page);
  const drawn = async (id: string) => Object.values((await drawnSides(page, id)) ?? {}).some(Boolean);
  const views: [string, string, string[], string[]][] = [
    ['skullbase', 'orbitozygomatic', ['tb_optic_chiasm', 'tb_pituitary_stalk', 'sb_anterior_communicating_artery', 'sb_posterior_communicating_artery', 'sb_basilar_artery',
      'sb_posterior_cerebral_artery_p1_p2', 'sb_superior_cerebellar_artery', 'tb_trochlear_nerve_iv'], []],
    ['skullbase', 'transsylvian', ['tb_optic_chiasm', 'tb_pituitary_stalk', 'sb_anterior_communicating_artery', 'sb_posterior_communicating_artery', 'sb_basilar_artery', 'tb_olfactory_nerve_i'],
      ['sb_posterior_cerebral_artery_p1_p2', 'sb_superior_cerebellar_artery']],
    ['skullbase', 'retrosigmoid', ['tb_hypoglossal_nerve_xii', 'sb_superior_petrosal_sinus', 'tb_trochlear_nerve_iv'], []],
    ['skullbase', 'kawase', ['tb_oculomotor_nerve_iii', 'tb_trochlear_nerve_iv'], []],
    ['skullbase', 'far_lateral', ['tb_anterior_spinal_artery'], []],
    ['skullbase-v1', 'orbitozygomatic', ['sb_optic_chiasm', 'sb_pituitary_stalk', 'sb_anterior_communicating_artery', 'sb_posterior_communicating_artery', 'sb_basilar_artery', 'sb_posterior_cerebral_artery',
      'sb_superior_cerebellar_artery', 'sb_trochlear_nerve_iv'], []],
    ['skullbase-v1', 'lso', ['sb_optic_chiasm', 'sb_pituitary_stalk', 'sb_anterior_communicating_artery', 'sb_posterior_communicating_artery', 'sb_basilar_artery'], ['sb_posterior_cerebral_artery']],
  ];
  for (const [model, view, ids, absent] of views) {
    await open(page, `./${model}/#/atlas?g=${view}`);
    for (const id of ids) expect(await drawn(id), `${model} ${view}: ${id}`).toBe(true);
    for (const id of absent) expect(await drawn(id), `${model} ${view}: ${id}`).toBe(false);
  }
  // the summary says they are there to find, and the legend lists them
  await open(page, './skullbase/#/atlas?g=orbitozygomatic');
  await expect(page.locator('.pane:not([hidden]) article.card').first()).toContainText('turn the view to find them');
  // (the nerves and arteries fold under their groups: open them)
  for (let i = 0; i < 2; i++) await page.locator('.legend3d .lg-fold[aria-expanded="false"]').first().click();
  await expect(page.locator('.legend-box')).toContainText('Basilar artery');
  await expect(page.locator('.legend-box')).toContainText('Trochlear nerve');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// The subtemporal view (the owner's choices of 17 November 2026): a 5 x 5 cm flap over the zygomatic arch's root, the
// temporal lobe's lift as a slider, on both models
test('skull base: the subtemporal view opens with the temporal lobe lifted; its slider, its key and its link', async ({ page }) => {
  const g = guard(page);
  const hash = () => decodeURIComponent(new URL(page.url()).hash);
  const drawn = async (id: string) => Object.values((await drawnSides(page, id)) ?? {}).some(Boolean);
  // how far the slider's shape is on, on the right temporal lobe as drawn
  const lifted = () => page.evaluate(() => {
    let w = -1;
    type Node = { name?: string; userData?: { id?: string }; morphTargetDictionary?: Record<string, number>; morphTargetInfluences?: number[]; visible: boolean; parent?: Node | null };
    (window as unknown as { __atlas: { viewer: { scene: { traverse: (f: (x: Node) => void) => void } } } }).__atlas.viewer.scene.traverse((x) => {
      const i = x.morphTargetDictionary?.subtemporal;
      if (i !== undefined && x.morphTargetInfluences && x.visible) w = Math.max(w, x.morphTargetInfluences[i]);
    });
    return w;
  });
  for (const model of ['skullbase', 'skullbase-v1']) {
    await open(page, `./${model}/#/atlas?g=subtemporal`);
    const card = page.locator('.pane:not([hidden]) article.card').first();
    await expect(page.locator('.pane:not([hidden]) .card h2').first()).toHaveText('Subtemporal approach');
    // the view's own copy of the temporal lobe stands in for the lobe; the flap's bone is drawn removed
    expect(await drawn('br_temporal_lobe__subtemporal'), model).toBe(true);
    expect(await drawn('br_temporal_lobe'), model).toBe(false);
    expect(await drawn('sb_appr_subtemporal__removed'), model).toBe(true);
    // it opens lifted; the link says so
    const slider = page.locator('#sb-m-subtemporal');
    await expect(slider).toHaveValue('100');
    expect(await lifted(), model).toBe(1);
    expect(hash()).toContain('st=100');
    await expect(page.locator('.open-slider')).toContainText('Lift the temporal lobe (L)');
    await expect(page.locator('#sb-m-subtemporal-note')).toContainText('15.0 mm higher under the middle of the flap');
    // the key puts the lobe back, and the link keeps it there after a reload
    await page.keyboard.press('l');
    await settle(page);
    await expect.poll(hash).toContain('st=0');
    await expect(slider).toHaveValue('0');
    expect(await lifted(), model).toBe(0);
    await page.reload();
    await settle(page);
    await expect(page.locator('#sb-m-subtemporal')).toHaveValue('0');
    expect(await lifted(), model).toBe(0);
    // its text is sourced, and says what the model cannot show
    await expect(card).toContainText('5 × 5 cm');
    await expect(page.locator('.pane:not([hidden])')).toContainText('Nakov 2017');
    await expect(page.locator('.pane:not([hidden])')).toContainText('The vein of Labbé');
  }
  // what each model draws at the tentorial edge: the default model the vein of Labbé, the Z-Anatomy model its tentorium
  await open(page, './skullbase/#/atlas?g=subtemporal');
  for (const id of ['sb_vein_of_labbe', 'tb_oculomotor_nerve_iii', 'tb_trochlear_nerve_iv', 'sb_posterior_cerebral_artery_p1_p2', 'sb_superior_cerebellar_artery', 'sb_basilar_artery'])
    expect(await drawn(id), id).toBe(true);
  await open(page, './skullbase-v1/#/atlas?g=subtemporal');
  for (const id of ['sb_tentorium_cerebelli', 'sb_oculomotor_nerve_iii', 'sb_trochlear_nerve_iv', 'sb_posterior_cerebral_artery', 'sb_superior_cerebellar_artery'])
    expect(await drawn(id), id).toBe(true);
  expect(await drawn('br_insula'), 'the insula is left out on the Z-Anatomy model').toBe(false);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// D-008 (the owner's choices of 17 and 18 November 2026): four tracts the white-matter atlas lacks are drawn from the
// HCP-YA atlas's streamlines, the medial longitudinal fasciculus also under the floor of the fourth ventricle; a nucleus that
// serves several nerves says so on its card and on each nerve's; the trigeminal nerve's card says which of its four nuclei
// is drawn and what the sources say of them all. December 2026: tracts, nuclei and nerve courses in the pons and medulla put
// where two anatomical atlases have them, said on each one's card
test('brainstem: the HCP-YA tracts, the nuclei shared between nerves and the trigeminal nuclei', async ({ page }) => {
  const g = guard(page);
  const drawn = async (id: string) => Object.values((await drawnSides(page, id)) ?? {}).some(Boolean);
  const lookOf = (id: string) => page.evaluate((sid) => (window as unknown as { __atlas: { viewer: { items: Map<string, { look?: string }> } } }).__atlas.viewer.items.get(sid)?.look ?? null, id);
  // (a streamline tract has a kind and a role where a mesh has a look)
  const lineOf = (id: string) => page.evaluate((sid) => {
    const it = (window as unknown as { __atlas: { viewer: { items: Map<string, { kind: string; role?: string | null }> } } }).__atlas.viewer.items.get(sid);
    return it ? `${it.kind} ${it.role ?? null}` : null;
  }, id);
  const card = page.locator('.card.sel');
  // the tracts view lists and draws the four, as streamlines like the white-matter section's tracts beside them
  await open(page, './brainstem/#/atlas?g=tracts');
  expect(await lineOf('wm_ml')).toBe('lines key');
  for (const id of ['bs_t_mlf', 'bs_t_ctt', 'bs_t_stt', 'bs_t_ll']) {
    expect(await drawn(id), id).toBe(true);
    expect(await lineOf(id), id).toBe('lines key');
    await expect(page.locator(`.sb-item[data-id="${id}"]`)).toBeVisible();
  }
  await expect(page.locator('.legend3d .sw.line')).toHaveCount(12);
  const opacityOf = (id: string) => page.evaluate((sid) => (window as unknown as { __atlas: { viewer: { items: Map<string, { mat: { opacity: number } }> } } }).__atlas.viewer.items.get(sid)!.mat.opacity, id);
  const unchosen = { ml: await opacityOf('wm_ml'), stt: await opacityOf('bs_t_stt') };
  await expect(page.locator('.pane:not([hidden]) article.card').first()).toContainText('In the pons these four and the medial lemniscus have been moved to where anatomical atlases have them. The HCP-YA atlas ends near z = −50 mm');
  // a tract's card: what it is from sources, the published distances, and how it sits on this template, measured
  await page.locator('.sb-item[data-id="bs_t_mlf"]').click();
  await expect(card.locator('h2')).toHaveText('Medial longitudinal fasciculus (MLF)');
  await expect(card.locator('.eyebrow')).toHaveText('Tract · HCP-YA atlas');
  await expect(card.locator('.schematic-note')).toContainText('They stop near z = −50 mm because the atlas does');
  await expect(card.locator('.drawn-here')).toHaveText('In the pons this bundle has been moved to where an anatomical atlas has it (Rushmore 2020); the tractography atlas has it too far from the midline.');
  await expect(card.locator('.drawn-here a.src')).toHaveAttribute('href', 'https://doi.org/10.3389/fnana.2020.00040');
  await expect(card).toContainText('0.50 mm (left) and 0.48 mm (right) from the median sulcus');
  await expect(card.locator('a.src', { hasText: 'Li 2021' }).first()).toHaveAttribute('href', 'https://doi.org/10.1002/hbm.25670');
  await expect(card.locator('a.src', { hasText: 'Yeh 2018' }).first()).toHaveAttribute('href', 'https://doi.org/10.1016/j.neuroimage.2018.05.027');
  // (the read-out is a folded part of the card: its text as shown, so opened first)
  await openFold(card, 'How it sits on this template (measured)');
  const fit = await card.locator('.tract-fit').innerText();
  expect(fit).toMatch(/Streamlines drawn: \d+ \(left\) and \d+ \(right\)/);
  expect(fit).toMatch(/They run from z = −50\.\d mm \(left\) and −50\.\d mm \(right\), the atlas’s lower edge/);
  const inside = /Inside the fitted brainstem: (\d+) % \(left\) and (\d+) % \(right\) of their length/.exec(fit);
  expect(Number(inside?.[1])).toBeGreaterThan(80);
  expect(Number(inside?.[2])).toBeGreaterThan(80);
  expect(fit).toMatch(/Fluid on the T2 template: \d+ % \(left\) and \d+ % \(right\)/);
  expect(fit).toContain('Down to z = −13 mm the streamlines are drawn without a shift; below that they are moved');
  // the spinothalamic tract, drawn on through the medulla: not to the atlas's lower edge
  await page.locator('.sb-item[data-id="bs_t_stt"]').click();
  await expect(card.locator('h2')).toHaveText('Spinothalamic tract (STT)');
  await expect(card.locator('.schematic-note')).not.toContainText('They stop near');
  await expect(card.locator('.drawn-here')).toContainText('Below z −50 mm, and for some lines from higher up, its course is drawn, not tracked.');
  await openFold(card, 'How it sits on this template (measured)');
  await expect(card.locator('.tract-fit')).toContainText('They run from z = −65.0 mm (left) and −65.0 mm (right) up to');
  // a tract of the white-matter section says here too how it is drawn
  await page.locator('.sb-item[data-id="wm_ml"]').click();
  await expect(card.locator('h2')).toHaveText('Medial lemniscus');
  await expect(card.locator('.drawn-here')).toContainText('a sideways band in the lower pons, then an upright band beside the midline between the olives');
  // the lateral lemniscus, from another source
  await page.locator('.sb-item[data-id="bs_t_ll"]').click();
  await expect(card.locator('h2')).toHaveText('Lateral lemniscus (LL)');
  await expect(card).toContainText('inferior colliculus');
  await expect(card.locator('a.src', { hasText: 'Sitek 2019' }).first()).toHaveAttribute('href', 'https://doi.org/10.7554/elife.48932');
  // a chosen tract is seen among the eleven others: they fade back (with the viewer's setting off, as it is by
  // default), the deep nuclei stay as they are; with the card closed the tracts are drawn as before
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('atlas-view-prefs') ?? '{}').fadeOthers ?? false)).toBe(false);
  expect(await opacityOf('bs_t_ll')).toBe(1);
  expect(await opacityOf('wm_ml')).toBeLessThan(unchosen.ml * 0.5);
  expect(await opacityOf('bs_t_stt')).toBeLessThan(unchosen.stt * 0.5);
  expect(await page.evaluate(() => (window as unknown as { __atlas: { viewer: { items: Map<string, { look: string; faded?: boolean }> } } }).__atlas.viewer.items.get('rn')!.faded ?? false)).toBe(false);
  expect(await lookOf('rn')).toBe('primary');
  await card.locator('button.close').click();
  await settle(page);
  expect(await opacityOf('wm_ml')).toBe(unchosen.ml);
  expect(await opacityOf('bs_t_stt')).toBe(unchosen.stt);
  // the floor view: the fasciculus lies under the solid floor and is not drawn there (parts of it lie outside the
  // fitted surface and would show as stray lines); chosen from the view's card it is seen through the surface
  await open(page, './brainstem/#/atlas?g=sez_floor');
  expect(await lookOf('bs_pons')).toBe('primary');
  expect(await drawn('bs_t_mlf')).toBe(false);
  const under = page.locator('.under-surface');
  await expect(under).toContainText('Medial longitudinal fasciculus (MLF)');
  await expect(under).toContainText('Nucleus of abducens nerve');
  await under.locator('button[data-id="bs_t_mlf"]').click();
  await settle(page);
  await expect(card.locator('h2')).toHaveText('Medial longitudinal fasciculus (MLF)');
  expect(await lookOf('bs_pons')).toBe('shell');
  expect(await lineOf('bs_t_mlf')).toBe('lines key');
  expect(await drawn('bs_t_mlf')).toBe(true);
  expect(await lookOf('sez_suprafacial')).toBe('primary');
  // an entry zone chosen there puts the solid surface back
  await page.locator('.sb-item[data-id="sez_suprafacial"]').click();
  await settle(page);
  expect(await lookOf('bs_pons')).toBe('primary');
  // a nucleus that serves several nerves: its card names them and what each has in it, and links each nerve
  await open(page, './brainstem/#/atlas?g=cn_nuclei&sel=bs_n_ambiguus');
  await expect(card.locator('.eyebrow')).toHaveText('Cranial nerve nucleus · IX, X, XI');
  await expect(card.locator('dt', { hasText: 'Serves cranial nerves IX, X and XI' })).toBeVisible();
  await expect(card).toContainText('stylopharyngeus');
  await expect(card.locator('a.src', { hasText: 'García Santos 2018' }).first()).toHaveAttribute('href', 'https://doi.org/10.1007/s13244-018-0630-5');
  await expect(card.locator('button[data-id="bs_cn_accessory_nerve"]')).toBeVisible();
  // ... and each of its nerves lists it, saying with which nerves it is shared
  await card.locator('button[data-id="bs_cn_glossopharyngeal_nerve"]').click();
  await settle(page);
  await expect(card.locator('h2')).toHaveText('Glossopharyngeal nerve (IX)');
  await expect(card).toContainText('Nucleus ambiguus (shared with X and XI)');
  await expect(card).toContainText('Nucleus of solitary tract (shared with VII and X)');
  await expect(card).toContainText('Spinal trigeminal tract and nucleus (shared with V, VII and X)');
  await open(page, './brainstem/#/atlas?g=cn_nuclei&sel=bs_n_solitary');
  await expect(card.locator('.eyebrow')).toHaveText('Cranial nerve nucleus · VII, IX, X');
  await expect(card).toContainText('chorda tympani');
  // a nucleus of one nerve reads as before
  await open(page, './brainstem/#/atlas?g=cn_nuclei&sel=bs_n_hypoglossal');
  await expect(card.locator('.eyebrow')).toHaveText('Cranial nerve nucleus · XII');
  await expect(card).toContainText('Somatic efferent');
  // a nucleus drawn anew says how, with its sources
  await page.locator('.sb-item[data-id="bs_n_vestibular"]').click();
  await expect(card.locator('h2')).toHaveText('Vestibular nuclei');
  await expect(card.locator('.drawn-here')).toContainText('This shape is built from the four vestibular nuclei of the NextBrain atlas');
  expect(await card.locator('.drawn-here a.src').allTextContents()).toEqual(['NextBrain', 'Singh 2020']);
  // the new structure: listed, drawn, chosen by its address, with what it is and the nerves that use it
  await open(page, './brainstem/#/atlas?g=cn_nuclei&sel=bs_n_spinal_trigeminal');
  expect(await drawn('bs_n_spinal_trigeminal')).toBe(true);
  await expect(page.locator('.sb-item[data-id="bs_n_spinal_trigeminal"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(card.locator('h2')).toHaveText('Spinal trigeminal tract and nucleus');
  await expect(card.locator('.eyebrow')).toHaveText('Cranial nerve nucleus · V, VII, IX, X');
  await expect(card).toContainText('A long column in the side of the medulla that brings pain and temperature from the face.');
  await expect(card.locator('dt', { hasText: 'Serves cranial nerves V, VII, IX and X' })).toBeVisible();
  await expect(card).toContainText('Nerves that use it: trigeminal (pain and temperature), facial, glossopharyngeal (its general sensation), vagus.');
  // ... the facial nerve among them, whose card lists it
  await card.locator('button[data-id="bs_cn_facial_nerve"]').click();
  await settle(page);
  await expect(card.locator('h2')).toHaveText('Facial nerve (VII)');
  await expect(card).toContainText('Spinal trigeminal tract and nucleus (shared with V, IX and X)');
  // the entry zone beside it says on which side of the groove the shape is drawn
  await open(page, './brainstem/#/atlas?g=sez_medulla&sel=sez_posterolateral_sulcus');
  await openFold(card, 'How it is drawn here');
  await expect(card).toContainText('In this model the spinal trigeminal shape is drawn just inside this groove, not outside it; its depth in the medulla is approximate.');
  // the trigeminal nerve: one of its four nuclei is drawn, and the card says what the four are
  await open(page, './brainstem/#/atlas?g=overview&sel=bs_cn_trigeminal_nerve');
  const none = card.locator('.not-modelled');
  await expect(card.locator('.drawn-here')).toContainText('Of the four trigeminal nuclei only the spinal one is drawn.');
  await expect(card).toContainText('Spinal trigeminal tract and nucleus (shared with VII, IX and X)');
  for (const name of ['Principal sensory nucleus', 'Motor nucleus', 'Mesencephalic nucleus', 'Spinal nucleus']) await expect(none).toContainText(name);
  await expect(none.locator('a.src', { hasText: 'Turnbull 2025' }).first()).toHaveAttribute('href', 'https://doi.org/10.3390/brainsci16010061');
  // the oculomotor nerve, drawn anew to the cistern: how, from its sources, and where it leaves as drawn
  await open(page, './brainstem/#/atlas?g=overview&sel=bs_cn_oculomotor_nerve');
  await expect(card.locator('.schematic-note')).toContainText('Drawn anew from its nucleus to the cistern');
  await expect(card.locator('.drawn-here')).toContainText('as drawn here it leaves the midbrain just above the first part of the posterior cerebral artery and first passes down behind it.');
  expect(await card.locator('.drawn-here a.src').allTextContents()).toEqual(['Tomala 2026', 'Hajrović 2026', 'Rushmore 2020']);
  await openFold(card, 'Measured in this model');
  await expect(card).toContainText('Oculomotor nerve exit (MNI x, y, z): right 2.4, −15.7, −18.4 mm; left −2.4, −15.7, −18.4 mm');
  // the zone that was placed from the source model's nerve, and stays there, says so and gives where that nerve enters the peduncle
  await open(page, './brainstem/#/atlas?g=sez_midbrain&sel=sez_perioculomotor');
  await expect(card.locator('.zone-held')).toHaveText('Not redrawn yet: this line was placed from the source model’s oculomotor nerve, before the nerve’s course was corrected, and lies inside the cerebral peduncle.');
  await openFold(card, 'Measured in this model');
  await expect(card).toContainText('Where the source model’s oculomotor nerve enters the cerebral peduncle, which this line was placed from (MNI x, y, z): right 5.9, −16.0, −19.1 mm; left −5.9, −16.0, −19.1 mm');
  await open(page, './brainstem/#/atlas?g=sez_pons&sel=sez_supratrigeminal');
  await expect(card.locator('.zone-held')).toContainText('the corrected nerve leaves the midbrain 5 mm nearer the midline.');
  // the atlas is credited with its licence and the HCP terms, and the Sources page gives the measured fit
  await page.goto('./brainstem/#/credits');
  await expect(page.locator('#hcp842')).toContainText('CC BY-SA 4.0');
  await expect(page.locator('#hcp842')).toContainText('WU-Minn HCP Open Access Data Use Terms');
  await expect(page.locator('#hcp842 a[href="https://doi.org/10.5281/zenodo.3627772"]').first()).toBeVisible();
  await expect(page.locator('#hcp842 a[href="https://brain.labsolver.org/hcp_trk_atlas.html"]', { hasText: 'Source page' })).toBeVisible();
  // the two atlases the places were read from, each with its licence
  await expect(page.locator('#nextbrain')).toContainText('CC0 1.0');
  await expect(page.locator('#rushmore2020')).toContainText('CC BY 4.0');
  await page.goto('./brainstem/#/sources');
  await expect(page.locator('#hcp-tracts')).toContainText("The atlas's grid ends at z = -50.5 mm");
  await expect(page.locator('.page:not([hidden])')).toContainText('from the centre of the atlas’s first voxel');
  await expect(page.locator('.page:not([hidden])')).toContainText('Down to z = −13 mm no shift was applied; below that the streamlines were moved');
  // what is cited: the notes on how something is drawn, where they name their source; how the web page was read
  await expect(page.locator('.page:not([hidden])')).toContainText('those that name an atlas, a paper or a web page as the source of a place or a figure cite it.');
  await expect(page.locator('.page:not([hidden])')).toContainText('the one web page (UTHealth Neuroanatomy Online) against that page as read on 29 December 2026');
  // (a web page among the references has no DOI and no PubMed link)
  await expect(page.locator('.refs li', { hasText: 'Neuroanatomy Online' }).locator('a')).toHaveText(['Source page']);
  await expect(page.locator('.page:not([hidden])')).toContainText('Sitek KR');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// the owner, 18 November 2026: a chosen tract should be seen among the others, in every section that draws tracts
// (the brainstem's and the DBS section's tests cover theirs: above, and smoke.spec.ts's legend test)
test('tracts: a chosen tract fades the other tracts back, whatever the "Fade the rest" setting', async ({ page }) => {
  const g = guard(page);
  const opacityOf = (id: string) => page.evaluate((sid) => (window as unknown as { __atlas: { viewer: { items: Map<string, { mat: { opacity: number; linewidth: number } }> } } }).__atlas.viewer.items.get(sid)!.mat.opacity, id);
  await open(page, './tracts/#/atlas?g=language');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('atlas-view-prefs') ?? '{}').fadeOthers ?? false)).toBe(false);
  const before = { af: await opacityOf('wm_af'), ifof: await opacityOf('wm_ifof') };
  await open(page, './tracts/#/atlas?g=language&sel=wm_af');
  await expect(page.locator('.card.sel h2')).toContainText('Arcuate fasciculus');
  expect(await opacityOf('wm_af')).toBe(1);
  expect(await opacityOf('wm_ifof')).toBeLessThan(before.ifof * 0.5);
  // another tract chosen: the first fades with the rest
  await open(page, './tracts/#/atlas?g=language&sel=wm_ifof');
  expect(await opacityOf('wm_ifof')).toBe(1);
  expect(await opacityOf('wm_af')).toBeLessThan(before.af * 0.5);
  // nothing chosen: all as they were
  await open(page, './tracts/#/atlas?g=language');
  expect(await opacityOf('wm_af')).toBe(before.af);
  expect(await opacityOf('wm_ifof')).toBe(before.ifof);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// B-007 (the owner's choices of 18 November 2026): a tract card says where the bundle's streamlines end on the cortex,
// measured (in place of the published table of the areas it overlaps); choosing a tract draws the patch where its
// ends are densest; the cortex section's label cards list the tracts that end there; the two link to each other
test('tracts: where the streamlines end, on the card, in 3D and on the cortex cards', async ({ page }) => {
  const g = guard(page);
  type Items = { __atlas: { viewer: { items: Map<string, { look?: string; nodes: Record<string, { visible: boolean } | undefined> }> } } };
  const shown = (id: string) => page.evaluate((sid) => {
    const it = (window as unknown as Items).__atlas.viewer.items.get(sid);
    return it ? Object.values(it.nodes).some((n) => n?.visible) : false;
  }, id);
  await open(page, './tracts/#/atlas?g=language');
  expect(await shown('wm_af__ends')).toBe(false);
  await open(page, './tracts/#/atlas?g=language&sel=wm_af');
  const card = page.locator('.card.sel');
  const ends = card.locator('.tract-ends');
  await expect(card.locator('dt', { hasText: 'Where its streamlines end (measured)' })).toBeVisible();
  // (a folded part of the card: opened, for the note inside it that is pressed and the texts read as shown below)
  await expect(ends).toBeHidden();
  await openFold(card, 'Where its streamlines end (measured)');
  await expect(ends).toBeVisible();
  await expect(card.locator('dt', { hasText: 'Brodmann areas' })).toHaveCount(0);
  await expect(ends).toContainText('Front end');
  await expect(ends).toContainText('Back end');
  await expect(ends.locator('a.area', { hasText: 'Opercular part of the inferior frontal gyrus' }).first()).toHaveAttribute('href', '../cortex/#/atlas?sel=ctx_g_front_inf_opercular&h=L');
  await expect(ends).toContainText('Drawn in 3D with the tract');
  await ends.locator('summary', { hasText: 'Where streamlines end is not where a tract connects' }).click();
  await expect(ends.locator('a.src', { hasText: 'Schilling 2018' }).first()).toHaveAttribute('href', 'https://doi.org/10.1002/hbm.23936');
  await expect(ends.locator('a.src', { hasText: 'Maier-Hein 2017' }).first()).toHaveAttribute('href', 'https://doi.org/10.1038/s41467-017-01285-x');
  // the patch is drawn, in the legend, and goes with the selection
  expect(await shown('wm_af__ends')).toBe(true);
  await expect(page.locator('.legend3d li', { hasText: 'AF: where its streamlines end' })).toBeVisible();
  // the IFOF passes the insula (the published table listed it): it does not end there
  await open(page, './tracts/#/atlas?g=language&sel=wm_ifof');
  await expect(card.locator('.tract-end')).toHaveCount(2);
  await openFold(card, 'Where its streamlines end (measured)');
  for (const t of await card.locator('.tract-end').allInnerTexts()) { expect(t).toMatch(/end/); expect(t).not.toMatch(/insula/i); }
  // a tract that does not reach the cerebral cortex says so, and has no patch
  await open(page, './tracts/#/atlas?g=fossa_peduncles&sel=wm_mcp');
  await expect(card.locator('.tract-ends')).toContainText('Not at the cerebral cortex');
  await expect(card.locator('.tract-ends')).toContainText('No patch is drawn');
  // a cortex label card lists the tracts that end on it; a label linked without a view opens a view that shows it
  await open(page, './cortex/#/atlas?sel=ctx_g_oc_temp_med_lingual&h=L');
  expect(new URL(page.url()).hash).toContain('v=medial');
  const here = page.locator('.card.sel .tract-ends-here');
  await expect(here).toContainText('Optic radiation, back end');
  await expect(here.locator('a', { hasText: 'Optic radiation' })).toHaveAttribute('href', '../tracts/#/atlas?sel=wm_or');
  // ... and the link back opens a group that holds the tract, with its card
  await open(page, './tracts/#/atlas?sel=wm_or');
  expect(new URL(page.url()).hash).toContain('g=visual');
  await expect(card.locator('h2')).toContainText('Optic radiation');
  expect(await shown('wm_or__ends')).toBe(true);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// the roadmap's figure export (the owner's choices of 19 November 2026): "Save image" opens a dialog to choose what the
// image holds (labels, compass, legend, caption), its size, and how the caption names the licences; the PNG is saved
// with the view's name and the date
test('save image: the dialog, its choices kept, and a PNG of the chosen size with its caption', async ({ page }) => {
  const g = guard(page);
  await open(page, './tracts/#/atlas?g=language&sel=wm_af');
  const btn = page.locator('.tbtn', { hasText: 'Save image' });
  const panel = page.locator('.fig-panel');
  await btn.click();
  await expect(panel).toBeVisible();
  await expect(btn).toHaveAttribute('aria-expanded', 'true');
  // the defaults: labels, compass and caption; licences in full; twice the screen
  await expect(panel.locator('input[data-k="labels"]')).toBeChecked();
  await expect(panel.locator('input[data-k="legend"]')).not.toBeChecked();
  await expect(panel.locator('input[name="fig-licences"][value="full"]')).toBeChecked();
  await expect(panel.locator('input[name="fig-size"][value="2x"]')).toBeChecked();
  const canvas = await page.locator('.stage canvas').boundingBox();
  await expect(panel).toContainText(`Twice the screen ${Math.round(canvas!.width * 2)} × ${Math.round(canvas!.height * 2)} pixels`);
  // without the caption, the licence choice is off and the dialog says what that means
  await panel.locator('input[data-k="caption"]').uncheck();
  await expect(panel.locator('input[name="fig-licences"][value="short"]')).toBeDisabled();
  await expect(panel.locator('.fig-warn')).toBeVisible();
  await panel.locator('input[data-k="caption"]').check();
  await panel.locator('input[data-k="legend"]').check();
  await panel.locator('input[name="fig-size"][value="1x"]').check();
  // Escape closes it; the choices are kept
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await btn.click();
  await expect(panel.locator('input[data-k="legend"]')).toBeChecked();
  await expect(panel.locator('input[name="fig-size"][value="1x"]')).toBeChecked();
  // the PNG: named for the view and the date, as large as the view (as on screen) with the legend beside it and the
  // caption under it
  const [download] = await Promise.all([page.waitForEvent('download'), panel.locator('.fig-save').click()]);
  expect(download.suggestedFilename()).toMatch(/^open-neuroanatomy-atlas-arcuate-fasciculus-white-matter-tracts-\d{4}-\d\d-\d\d\.png$/);
  const file = await download.path();
  const { readFileSync } = await import('node:fs');
  const png = readFileSync(file);
  expect(png.subarray(1, 4).toString()).toBe('PNG');
  const w = png.readUInt32BE(16), hgt = png.readUInt32BE(20);
  expect(w).toBe(Math.round(canvas!.width) + 280);
  expect(hgt).toBeGreaterThan(Math.round(canvas!.height) + 60);
  await expect(panel.locator('[role="status"]')).toContainText(`(${w} × ${hgt} pixels)`);
  if (process.env.FIGURE_OUT) (await import('node:fs')).copyFileSync(file, process.env.FIGURE_OUT);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// every section's "Save image" makes a PNG, also over MRI slices and in the ventricles' endoscopic view (drawn in two
// parts), with the licences in short, in the dark theme
test('save image: a PNG from every kind of view', async ({ page }) => {
  test.setTimeout(300_000);
  const g = guard(page);
  await page.addInitScript(() => {
    try {
      localStorage.setItem('atlas-figure-prefs', JSON.stringify({ labels: true, compass: true, legend: true, caption: true, size: '1x', licences: 'short' }));
      localStorage.setItem('dbs-atlas-theme', 'dark');
    } catch { /* about:blank has no storage */ }
  });
  for (const [name, url] of [
    ['dbs-slices', './dbs/#/atlas?i=pd&ax=-4'], ['skullbase', './skullbase/#/atlas?g=pterional'], ['ventricles-etv', './ventricles/#/atlas?g=etv'],
    ['cortex', './cortex/#/atlas?v=lateral'], ['spine', './spine/#/atlas'], ['brainstem', './brainstem/#/atlas?g=tracts'], ['vascular', './vascular/#/atlas'],
  ] as const) {
    await open(page, url);
    // (the legend box closed: in the endoscopic view, open, it covers the toolbar's left end; it is still drawn)
    await page.evaluate(() => { (document.querySelector('.legend-box') as HTMLDetailsElement).open = false; });
    await page.locator('.tbtn', { hasText: 'Save image' }).click();
    const panel = page.locator('.fig-panel');
    await expect(panel.locator('input[name="fig-licences"][value="short"]'), name).toBeChecked();
    // (the whole of Save in the window: under a notice of two lines the panel once ran out of it at the bottom)
    await expect(panel.locator('.fig-save'), name).toBeInViewport({ ratio: 1 });
    const [download] = await Promise.all([page.waitForEvent('download'), panel.locator('.fig-save').click()]);
    const png = (await import('node:fs')).readFileSync(await download.path());
    const canvas = await page.locator('.stage canvas').boundingBox();
    expect(png.readUInt32BE(16), name).toBe(Math.round(canvas!.width) + 280);
    if (process.env.FIGURE_DIR) (await import('node:fs')).copyFileSync(await download.path(), `${process.env.FIGURE_DIR}/${name}.png`);
    await page.keyboard.press('Escape');
  }
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// the roadmap's citation panel (the owner's choices of 19 November 2026): a folded "Sources for this view" at the foot
// of the panel's open tab, every reference its cards cite once each, with a button that copies them all
test('sources for this view: the references the cards cite, following the view, copied as text', async ({ page }) => {
  const g = guard(page);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, './tracts/#/atlas?g=language&sel=wm_af');
  const pane = page.locator('.panel .pane:not([hidden])');
  const block = pane.locator('.view-sources');
  // as many as the distinct citations of the tab's links, at its foot, folded
  const distinct = () => pane.evaluate((el) => new Set([...el.querySelectorAll('a.src')].filter((a) => !a.closest('.view-sources')).map((a) => (a as HTMLAnchorElement).title)).size);
  const n = await distinct();
  expect(n).toBeGreaterThan(5);
  await expect(block.locator('summary')).toHaveText(`Sources for this view (${n})`);
  expect(await pane.evaluate((el) => el.lastElementChild?.classList.contains('view-sources'))).toBe(true);
  expect(await block.evaluate((d) => (d as HTMLDetailsElement).open)).toBe(false);
  await block.locator('summary').click();
  await expect(block.locator('li')).toHaveCount(n);
  // sorted by citation, each with its link
  const cites = await block.locator('li').evaluateAll((lis) => lis.map((li) => li.firstChild!.textContent!.trim()));
  expect(cites).toEqual([...cites].sort((a, b) => a.localeCompare(b, 'en')));
  await expect(block.locator('li a').first()).toHaveAttribute('href', /^https:\/\/doi\.org\//);
  // Copy all: the citations, one to a line
  await block.locator('button', { hasText: 'Copy all' }).click();
  expect((await page.evaluate(() => navigator.clipboard.readText())).split('\n')).toEqual(cites);
  // another tract: the list follows
  await page.locator('.sb-item, .chip, button', { hasText: /^IFOF/ }).first().click();
  await settle(page);
  await expect(page.locator('.card.sel h2')).toContainText('Inferior fronto-occipital');
  await expect(block.locator('summary')).toHaveText(`Sources for this view (${await distinct()})`);
  // a tab without citations has none
  await page.locator('[role="tab"]', { hasText: 'Layers' }).click();
  await expect(page.locator('.panel .pane:not([hidden]) .view-sources')).toHaveCount(0);
  // the DBS section too
  await open(page, './dbs/#/atlas?i=pd');
  await expect(page.locator('.panel .pane:not([hidden]) .view-sources summary')).toContainText(/^Sources for this view \(\d+\)$/);
  // and Save image can list them in its caption (off by default, and only with the caption)
  await page.locator('.tbtn', { hasText: 'Save image' }).click();
  const refs = page.locator('.fig-panel input[data-k="refs"]');
  await expect(refs).not.toBeChecked();
  await page.locator('.fig-panel input[data-k="caption"]').uncheck();
  await expect(refs).toBeDisabled();
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// the roadmap's isolate and per-structure transparency (the audit's UI-21; the owner's choices of 19 November 2026):
// a bar on the 3D view for the selected structure: "Show only this", "Fade the rest", and its own opacity, kept in
// the link
test('the selected structure’s bar: show only this, fade the rest, its own opacity in the link', async ({ page }) => {
  const g = guard(page);
  type V = { __atlas: { viewer: { shownIds(): string[]; items: Map<string, { nodes: Record<string, { material: { opacity: number } } | undefined> }> } } };
  const shown = () => page.evaluate(() => (window as unknown as V).__atlas.viewer.shownIds());
  const opacityOf = (id: string) => page.evaluate((sid) => Object.values((window as unknown as V).__atlas.viewer.items.get(sid)!.nodes).find(Boolean)!.material.opacity, id);
  const bar = page.locator('.sbar');
  // nothing selected: no bar
  await open(page, './skullbase/#/atlas?g=floor&hid=sb_vomer');
  await expect(bar).toBeHidden();
  await open(page, './skullbase/#/atlas?g=floor&sel=sb_temporal_bone&hid=sb_vomer');
  await expect(bar).toBeVisible();
  await expect(bar.locator('.sbar-name')).toHaveText('Temporal bone');
  // its own opacity: drawn so, in the link, and back from it
  const range = bar.locator('input[type="range"]');
  await range.fill('30');
  await settle(page);
  expect(await opacityOf('sb_temporal_bone')).toBeCloseTo(0.3, 2);
  expect(new URL(page.url()).hash).toContain('sop=sb_temporal_bone%3A0.30');
  await expect(bar.locator('output')).toHaveText('30%');
  await page.reload();
  await settle(page);
  expect(await opacityOf('sb_temporal_bone')).toBeCloseTo(0.3, 2);
  await expect(bar.locator('input[type="range"]')).toHaveValue('30');
  // show only this: every other structure drawn is hidden; pressed again, what it hid comes back, not what the reader
  // had hidden before (the vomer)
  const before = await shown();
  expect(before.length).toBeGreaterThan(10);
  expect(before).not.toContain('sb_vomer');
  await bar.locator('button', { hasText: 'Show only this' }).click();
  await settle(page);
  expect(await shown()).toEqual(['sb_temporal_bone']);
  await expect(bar.locator('button', { hasText: 'Show all again' })).toHaveAttribute('aria-pressed', 'true');
  await bar.locator('button', { hasText: 'Show all again' }).click();
  await settle(page);
  expect((await shown()).sort()).toEqual([...before].sort());
  expect(new URL(page.url()).hash).toContain('hid=sb_vomer');
  // fade the rest: the viewer's setting, on and off
  const fade = bar.locator('button', { hasText: 'Fade the rest' });
  await fade.click();
  await expect(fade).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('atlas-view-prefs') ?? '{}').fadeOthers)).toBe(true);
  await fade.click();
  await expect(fade).toHaveAttribute('aria-pressed', 'false');
  // another view: the structure's own opacity goes, as the hidden list does
  await page.locator('.chip', { hasText: 'Temporal bones' }).first().click();
  await settle(page);
  expect(new URL(page.url()).hash).not.toContain('sop=');
  // the same bar in another section, for a tract
  await open(page, './tracts/#/atlas?g=language&sel=wm_af');
  await expect(bar.locator('.sbar-name')).toHaveText('Arcuate fasciculus');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// the roadmap's slices under every MNI section (the owner's choices of 19 November 2026): the cortex section's Slices
// tab, the MRI templates under the pial surface, none over the inflated one, all off unless the link has them
test('cortex: MRI slices under the pial surface, kept in the link, not drawn over the inflated surface', async ({ page }) => {
  const g = guard(page);
  const planes = () => page.evaluate(() => (window as unknown as { __atlas: { viewer: { slices: { group: { children: { name: string; visible: boolean }[] } } } } }).__atlas.viewer.slices.group.children.filter((c) => c.visible).map((c) => c.name));
  await open(page, './cortex/#/atlas?v=lateral');
  expect(await planes()).toEqual([]);
  await page.locator('.ptab', { hasText: 'Slices' }).click();
  const pane = page.locator('.panel .pane:not([hidden])');
  await pane.locator('[data-axis="coronal"] input[data-k="on"]').check();
  await settle(page);
  expect(await planes()).toEqual(['slice-coronal']);
  await pane.locator('input[name="sliceseq"][value="t2"]').check();
  await settle(page);
  const hash = new URL(page.url()).hash;
  expect(hash).toMatch(/[?&]co=/);
  expect(hash).toContain('seq=t2');
  // the link reopens them
  await open(page, `./cortex/${hash}`);
  expect(await planes()).toEqual(['slice-coronal']);
  // over the inflated surface, none, and the tab says why; back on the pial surface, there again
  await page.locator('.tbtn', { hasText: 'Inflated' }).click();
  await settle(page);
  expect(await planes()).toEqual([]);
  await page.locator('.ptab', { hasText: 'Slices' }).click();
  await expect(page.locator('.panel .pane:not([hidden]) .inflated-note')).toBeVisible();
  await page.locator('.tbtn', { hasText: 'Pial' }).click();
  await settle(page);
  expect(await planes()).toEqual(['slice-coronal']);
  await expect(page.locator('.panel .pane:not([hidden]) .inflated-note')).toBeHidden();
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// P1-17, UI-24: without WebGL the endoscope views threw "getClearColor is not a function", and the note sat under the
// legend with the 3D view's buttons still live
test('without WebGL: the note is a card above the legend, the 3D controls are hidden, the endoscope views do not throw', async ({ page }) => {
  const g = guard(page);
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return /webgl/.test(kind) ? null : (get as (...a: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  for (const url of ['./ventricles/#/atlas?g=etv', './skullbase/#/atlas?g=endonasal', './#/atlas']) {
    await page.goto('about:blank');
    await page.goto(url);
    const note = page.locator('.no-webgl');
    await expect(note, url).toBeVisible();
    await expect(note, url).toContainText('hardware acceleration');
    await expect(page.locator('body'), url).toHaveAttribute('data-webgl', 'off');
    await expect(page.locator('.stage .toolbar'), url).toBeHidden();
    // the note is drawn over everything in the stage, the legend included: what is at its centre is the note
    const box = (await note.boundingBox())!;
    const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('.no-webgl') !== null, [box.x + box.width / 2, box.y + box.height / 2]);
    expect(top, url).toBe(true);
    // the panel still works: a card is shown
    await expect(page.locator('.panel .pane:not([hidden]) .card').first(), url).toBeVisible();
    await page.waitForTimeout(1500);
  }
  expect(g.external).toEqual([]);
  expect(g.errors.filter((e) => !/WebGL/i.test(e))).toEqual([]);
});

// P1-24: a link naming a view, structure, level or page the section does not have opened the default without a word
test('links: what a link names and the section does not have is said under the header; good links say nothing', async ({ page }) => {
  const g = guard(page);
  const bad: [string, RegExp][] = [
    ['./skullbase-v1/#/atlas?g=knosp_3b', /the view “knosp_3b”/],
    ['./skullbase-ct/#/grading', /the page “grading”/],
    ['./spine/#/atlas?r=lumbar&lv=T5', /the level “T5”/],
    ['./brainstem/#/atlas?g=overview&sel=bs_nothing', /the structure “bs_nothing”/],
    ['./#/atlas?i=nonsense', /the indication “nonsense”/],
  ];
  for (const [url, what] of bad) {
    await open(page, url);
    const note = page.locator('.link-note');
    await expect(note, url).toBeVisible();
    await expect(note, url).toContainText(what);
    await note.getByRole('button', { name: 'Dismiss' }).click();
    await expect(note, url).toBeHidden();
  }
  // a link the site itself makes says nothing
  for (const url of ['./skullbase/#/atlas?g=transsylvian', './skullbase-ct/#/credits', './spine/#/atlas?r=lumbar&lv=L4', './cortex/#/atlas?sel=ctx_g_postcentral',
    './tracts/#/atlas?g=language&sel=wm_af', './ventricles/#/atlas?g=etv', './vascular/#/grading', './#/atlas?i=pd']) {
    await open(page, url);
    await expect(page.locator('.link-note'), url).toHaveCount(0);
  }
  // a link followed later replaces the note
  await open(page, './brainstem/#/atlas?g=nowhere');
  await expect(page.locator('.link-note')).toContainText('the view “nowhere”');
  await page.evaluate(() => { location.hash = '#/atlas?g=overview'; });
  await expect(page.locator('.link-note')).toHaveCount(0);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// UI-10, UI-14, UI-16, UI-19, UI-22, UI-23, UI-27, P2S-20: the interface's smaller findings
test('interface: view options, swatch edges, the legend capped, panels in order, old links, styles without attributes', async ({ page }) => {
  const g = guard(page);
  // a link from before the sections still lands in the DBS section (the redirect moved out of an inline script)
  await page.goto('about:blank');
  await page.goto('./#/atlas?i=pd');
  await expect(page).toHaveURL(/\/dbs\/#\/atlas\?i=pd/);
  await settle(page);
  // one "Settings" no more: the gear is "View options", the DBS page "Indications shown"
  await expect(page.locator('.view-settings-btn')).toContainText('View options');
  await expect(page.locator('a.navlink[data-page="settings"]')).toHaveText('Indications shown');
  // a swatch's colour reaches it without a style attribute (the CSS object model), with its ink edge
  const sw = page.locator('.legend-box .sw.solid').first();
  await expect(sw).toBeVisible();
  const look = await sw.evaluate((el) => ({ attr: el.getAttribute('style'), bg: getComputedStyle(el).backgroundColor, edge: getComputedStyle(el).boxShadow }));
  expect(look.bg).not.toBe('rgba(0, 0, 0, 0)');
  expect(look.edge).toContain('inset');
  // the legend's height is capped (it was a percentage of nothing)
  await open(page, './skullbase/#/atlas');
  const [lg, st] = await Promise.all([page.locator('.legend-box').boundingBox(), page.locator('.stage').boundingBox()]);
  expect(lg!.height).toBeLessThanOrEqual(st!.height * 0.5);
  // the skull base's model chooser is at the foot of the panel, after the view's card
  const order = await page.locator('.panel .pane:not([hidden])').evaluate((p) => {
    const kids = [...p.children];
    return { model: kids.findIndex((k) => k.classList.contains('model-chips')), card: kids.findIndex((k) => k.matches('article.card')) };
  });
  expect(order.model).toBeGreaterThan(order.card);
  await expect(page.locator('.model-chips .chip[aria-pressed="true"]')).not.toHaveAttribute('href');
  // the ventricles' anatomy view: its description before the shape slider
  await open(page, './ventricles/#/atlas?g=ventricles');
  const v = await page.locator('.panel .pane:not([hidden])').evaluate((p) => {
    const kids = [...p.children];
    return { shape: kids.findIndex((k) => k.matches('section.scope')), card: kids.findIndex((k) => k.matches('article.card')) };
  });
  expect(v.shape).toBeGreaterThan(v.card);
  // the home page says not every section is the MNI template
  await page.goto('about:blank');
  await page.goto('./');
  await expect(page.locator('.disclaimer')).toContainText('single-patient CT');
  await expect(page.locator('header a.navlink')).toHaveCount(0);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('interface: a phone held sideways shows the stage beside the panel at full height', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  await page.goto('./skullbase/#/atlas');
  await expect(page.locator('.stage canvas')).toBeVisible();
  const [st, pn] = await Promise.all([page.locator('.stage').boundingBox(), page.locator('.panel').boundingBox()]);
  expect(st!.height).toBeGreaterThan(200);
  expect(pn!.x).toBeGreaterThanOrEqual(st!.x + st!.width - 2);
  await expect(page.locator('.stage .readout-box, .stage .readout').first()).toContainText(/Tap a structure/);
  await ctx.close();
});

// MC-17, MC-18: a midline structure kept whole in its R node vanished with Side = Left; a tumour view's moved copies
// hold the right half only, and the parts they stand in for were hidden whole, so Side = Both had no left hindbrain
test('skull base: midline structures stay with Side = Left; a tumour view draws the untouched left half beside the moved copies', async ({ page }) => {
  const g = guard(page);
  type V = { items: Map<string, { nodes: Record<string, { visible: boolean } | undefined> }> };
  const visible = (id: string, side: 'L' | 'R') => page.evaluate(([i, s]) => {
    const v = (window as unknown as { __atlas: { viewer: V } }).__atlas.viewer;
    return v.items.get(i)?.nodes[s]?.visible ?? null;
  }, [id, side] as const);
  await open(page, './skullbase-v1/#/atlas?g=veins&h=L');
  await expect.poll(() => visible('sb_superior_sagittal_sinus', 'R'), { timeout: SETTLED }).toBe(true);
  await open(page, './skullbase/#/atlas?g=koos_iii&h=B');
  await expect.poll(() => visible('pf_cerebellar_hemisphere__koos_3', 'R'), { timeout: SETTLED }).toBe(true);
  await expect.poll(() => visible('pf_cerebellar_hemisphere', 'L'), { timeout: SETTLED }).toBe(true);
  expect(await visible('pf_cerebellar_hemisphere', 'R')).toBe(false);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// The side panel's controls in a tumour view (12 December 2026): a moved copy holds the right half and its part's left
// half is drawn beside it, one structure to the reader; the copy's own eye, its list's "Hide all" and its branch group's
// eye hid only the copy, and selecting it lit only the right half
test('skull base tumour views: the panel hides, shows and selects a displaced structure whole, both halves', async ({ page }) => {
  const g = guard(page);
  type V = { items: Map<string, { nodes: Record<string, { visible: boolean } | undefined>; mats: { solid: { emissive: { getHex(): number } } } }> };
  const halves = (part: string, copy: string) => page.evaluate(([p, c]) => {
    const v = (window as unknown as { __atlas: { viewer: V } }).__atlas.viewer;
    return { left: v.items.get(p)?.nodes.L?.visible ?? null, right: v.items.get(c)?.nodes.R?.visible ?? null };
  }, [part, copy] as const);
  const lit = (part: string, copy: string) => page.evaluate(([p, c]) => {
    const v = (window as unknown as { __atlas: { viewer: V } }).__atlas.viewer;
    return { left: v.items.get(p)!.mats.solid.emissive.getHex() !== 0, right: v.items.get(c)!.mats.solid.emissive.getHex() !== 0 };
  }, [part, copy] as const);
  const opacity = (part: string, copy: string) => page.evaluate(([p, c]) => {
    const v = (window as unknown as { __atlas: { viewer: { items: Map<string, { nodes: Record<string, { material: { opacity: number } } | undefined> }> } } }).__atlas.viewer;
    const of = (id: string, side: string) => Math.round(v.items.get(id)!.nodes[side]!.material.opacity * 100) / 100;
    return { left: of(p, 'L'), right: of(c, 'R') };
  }, [part, copy] as const);
  const both = { left: true, right: true }, neither = { left: false, right: false };
  for (const [url, part, copy, list] of [
    ['./skullbase/#/atlas?g=koos_iv&h=B', 'tb_anterior_inferior_cerebellar_artery', 'tb_anterior_inferior_cerebellar_artery__koos_4', 'Arteries'],
    ['./skullbase/#/atlas?g=meningioma_petroclival&h=B', 'tb_posterior_inferior_cerebellar_artery_fitted_course', 'tb_posterior_inferior_cerebellar_artery_fitted_course__men_petroclival', 'Arteries'],
    ['./skullbase-v1/#/atlas?g=koos_iv&h=B', 'sb_anterior_inferior_cerebellar_artery', 'sb_anterior_inferior_cerebellar_artery__koos_4', 'Arteries'],
  ] as const) {
    await open(page, url);
    const entry = page.locator(`.pane:not([hidden]) .sb-entry:has(.sb-item[data-id="${copy}"])`);
    await expect(entry).toHaveCount(1);
    expect(await halves(part, copy), `${url}: drawn`).toEqual(both);
    // the copy's own eye
    await entry.locator('.eye').click();
    await settle(page);
    expect(await halves(part, copy), `${url}: its eye hides`).toEqual(neither);
    await expect(entry.locator('.eye')).toHaveAttribute('aria-pressed', 'false');
    await entry.locator('.eye').click();
    await settle(page);
    expect(await halves(part, copy), `${url}: its eye shows`).toEqual(both);
    // its list's "Hide all" and "Show all"
    const head = page.locator('.pane:not([hidden]) .list-head', { hasText: list });
    await head.getByRole('button', { name: 'Hide all' }).click();
    await settle(page);
    expect(await halves(part, copy), `${url}: Hide all`).toEqual(neither);
    await head.getByRole('button', { name: 'Show all' }).click();
    await settle(page);
    expect(await halves(part, copy), `${url}: Show all`).toEqual(both);
    // the eye of the group of branches it is listed in
    const group = page.locator('.pane:not([hidden]) .cn-head:not(.single)', { has: page.locator('.eye') }).filter({ has: page.locator('xpath=following-sibling::*[1]', { has: page.locator(`.sb-item[data-id="${copy}"]`) }) });
    await expect(group).toHaveCount(1);
    await group.locator('.eye').click();
    await settle(page);
    expect(await halves(part, copy), `${url}: its group's eye hides`).toEqual(neither);
    await group.locator('.eye').click();
    await settle(page);
    expect(await halves(part, copy), `${url}: its group's eye shows`).toEqual(both);
    expect(new URL(page.url()).hash, url).not.toContain('hid=');
    // selected from the panel: both halves lit
    expect(await lit(part, copy), `${url}: nothing selected`).toEqual(neither);
    await entry.locator('.sb-item').click();
    await settle(page);
    expect(await lit(part, copy), `${url}: selected`).toEqual(both);
    // the selected structure's bar: "Show only this" keeps both halves, the opacity slider sets both
    await page.getByRole('button', { name: 'Show only this' }).click();
    await settle(page);
    expect(await halves(part, copy), `${url}: Show only this`).toEqual(both);
    expect(new URL(page.url()).hash, url).toContain('hid=');
    await page.getByRole('button', { name: 'Show all again' }).click();
    await settle(page);
    await page.locator('.sbar input[type=range]').evaluate((el: HTMLInputElement) => { el.value = '30'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await settle(page);
    expect(await opacity(part, copy), `${url}: opacity 30 %`).toEqual({ left: 0.3, right: 0.3 });
  }
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// The acoustic radiation (the owner's choices of 23 November 2026): HCP-1065's bundle ended 22 mm from Heschl's gyrus and
// was withdrawn; it is back as a shell from the Pandora atlas, a see-through solid among the streamlines, and is not
// drawn until its eye in the legend is clicked or its card is opened
test('tracts: the acoustic radiation is a shell, hidden until its eye is clicked', async ({ page }) => {
  const g = guard(page);
  type Items = { __atlas: { viewer: { items: Map<string, { kind: string; nodes?: Record<string, { visible: boolean } | undefined> }> } } };
  const drawn = (id: string) => page.evaluate((sid) => {
    const it = (window as unknown as Items).__atlas.viewer.items.get(sid);
    return it?.nodes ? Object.values(it.nodes).some((n) => n?.visible) : false;
  }, id);
  const row = page.locator('.legend3d li', { hasText: 'Acoustic radiation (a shell)' });
  await open(page, './tracts/#/atlas?g=ext_thalamic');
  // listed with the group's tracts, its eye off, nothing drawn; the link names no hidden tract
  await expect(page.locator('.tract-btn')).toHaveCount(4);
  await expect(row.locator('.eye')).toHaveAttribute('aria-pressed', 'false');
  await expect(row.locator('.sw')).toHaveClass(/patch/);
  expect(await drawn('wm_ar')).toBe(false);
  expect(new URL(page.url()).hash).not.toContain('hid=');
  // the eye shows it: a mesh, not lines; the link then says "nothing hidden", and opens the same view again
  await row.locator('.eye').click();
  await settle(page);
  await expect.poll(() => drawn('wm_ar')).toBe(true);
  expect(await page.evaluate(() => (window as unknown as Items).__atlas.viewer.items.get('wm_ar')!.kind)).toBe('mesh');
  await expect(row.locator('.eye')).toHaveAttribute('aria-pressed', 'true');
  expect(new URL(page.url()).hash).toMatch(/[?&]hid=(&|$)/);
  await open(page, page.url());
  await expect.poll(() => drawn('wm_ar')).toBe(true);
  // another group that holds it starts with it hidden again
  await page.locator('.grp-chips .chip', { hasText: 'Language and hearing' }).click();
  await settle(page);
  await expect(row.locator('.eye')).toHaveAttribute('aria-pressed', 'false');
  expect(await drawn('wm_ar')).toBe(false);
  // its card opens it: what the shell is, measured, with its sources and licence
  await page.locator('.tract-btn[data-tract="wm_ar"]').click();
  await settle(page);
  await expect.poll(() => drawn('wm_ar')).toBe(true);
  const card = page.locator('.card.sel');
  await expect(card.locator('h2')).toContainText('Acoustic radiation (AR)');
  await expect(card.locator('dt', { hasText: 'What the shell shows (measured)' })).toBeVisible();
  await expect(card.locator('dt', { hasText: 'Where its streamlines end' })).toHaveCount(0);
  await expect(card).toContainText('at least 90% of the people');
  await expect(card.locator('a.area', { hasText: 'Heschl’s gyrus' })).toHaveAttribute('href', '../cortex/#/atlas?sel=ctx_g_temp_sup_g_t_transv&h=L');
  await expect(card.locator('a.src', { hasText: 'Hansen 2021' }).first()).toHaveAttribute('href', 'https://doi.org/10.1007/s12021-020-09497-1');
  await expect(card).toContainText('Licence (CC BY 4.0) and source');
  // the credits name the atlas and its licence
  await open(page, './tracts/#/credits');
  await expect(page.locator('#pandora')).toContainText('CC BY 4.0');
  await expect(page.locator('#pandora')).toContainText('Hansen CB');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// UI-13: a measured distance was in no link, and Back left the section instead of returning to the view before
test('links: a measured distance is in the link and opens again; Back steps through the views looked at', async ({ page }) => {
  const g = guard(page);
  const grp = () => page.evaluate(() => (window as unknown as { __atlas: { state(): { grp: string } } }).__atlas.state().grp);
  const out = page.locator('.measure-out'), tool = page.locator('.tbtn', { hasText: 'Measure' });
  await open(page, './brainstem/#/atlas?g=overview');
  const box = (await page.locator('.viewer-host canvas').boundingBox())!;
  await page.keyboard.press('m');
  await page.mouse.click(box.x + box.width * 0.45, box.y + box.height * 0.45);
  await page.mouse.click(box.x + box.width * 0.55, box.y + box.height * 0.62);
  await expect(out).toContainText(/Distance \d/);
  const text = (await out.textContent())!;
  await expect.poll(() => new URL(page.url()).hash).toMatch(/[?&]m=(-?[\d.]+%2C){5}-?[\d.]+(&|$)/);
  // the link opens the same distance again, with the tool on
  await open(page, page.url());
  await expect(out).toHaveText(text);
  await expect(tool).toHaveAttribute('aria-pressed', 'true');
  // two other views, then Back twice and Forward once: each view again, and the first with its measurement
  const first = page.url();
  await page.locator('.grp-chips .chip', { hasText: 'Arteries' }).click();
  await settle(page);
  await page.locator('.grp-chips .chip', { hasText: 'Midbrain' }).click();
  await settle(page);
  expect(await grp()).toBe('sez_midbrain');
  await page.goBack();
  await expect.poll(grp).toBe('arteries');
  await page.goBack();
  await expect.poll(grp).toBe('overview');
  await settle(page);
  expect(page.url()).toBe(first);
  await expect(out).toHaveText(text);
  await page.goForward();
  await expect.poll(grp).toBe('arteries');
  // the camera, a selection and the tool itself add no entry: Back from here is still the first view
  await settle(page);
  await page.keyboard.press('h');
  await page.keyboard.press('m');
  await expect(tool).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => new URL(page.url()).hash).not.toMatch(/[?&]m=/);
  await page.goBack();
  await expect.poll(grp).toBe('overview');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// (found in the shell refactor) the endoscopes' keys were in no help
test('help: the ventricles and the skull base list their endoscopes\' keys', async ({ page }) => {
  await open(page, './ventricles/#/atlas?g=etv');
  const keys = () => page.locator('dialog.help dl').first().locator('dt').allTextContents();
  expect(await keys()).toEqual(expect.arrayContaining(['W  S', '← → ↑ ↓', 'Q  E', 'V']));
  await open(page, './skullbase/#/atlas?g=endonasal');
  expect(await keys()).toEqual(expect.arrayContaining(['← → ↑ ↓', 'W  S', 'Q  E']));
});

// AP-15: the "In" slider runs to the end of the scope's way, but the scope stops where it has no room (in front of the
// sphenoid's front wall until that is taken away), and the slider sprang back with no word: it now says how far the
// way is open. On v1 the scope stopped 26 mm in, under the nasal bones, and never came to the sinus.
// (on v1 the way comes to the sinus from below and beside it: taking the front wall away opens nothing in the scope's
// line there, the burr does)
for (const [model, least, wallOpens] of [['skullbase', 3, true], ['skullbase-v1', 70, false]] as const) {
  test(`endonasal (${model}): the In slider says how far the way is open${wallOpens ? ', and further once the front wall is taken away' : ''}`, async ({ page }) => {
    const g = guard(page);
    const first = page.locator('.endonasal .scope-range span').first();
    const note = /^In (\d+\.\d) mm \(the way is open to (\d+\.\d) of (\d+) mm\)$/;
    const read = async () => {
      await expect(first).toHaveText(note, { timeout: 30_000 });
      const m = note.exec((await first.textContent())!)!;
      return { at: Number(m[1]), open: Number(m[2]), of: Number(m[3]) };
    };
    // asked for more than the way's length: the scope goes as far as it has room, and the slider says so
    await open(page, `./${model}/#/atlas?g=endonasal&sc=R,200,0,0,0`);
    const shut = await read();
    expect(shut.at).toBe(shut.open);
    expect(shut.open).toBeGreaterThan(least);
    expect(shut.open).toBeLessThan(shut.of - 5);
    await open(page, `./${model}/#/atlas?g=endonasal&sc=R,200,0,0,0&rm=face`);
    await expect(page.locator('.endonasal .chip', { hasText: 'taken away' })).toHaveCount(1, { timeout: 30_000 });
    const opened = await read();
    expect(opened.of).toBe(shut.of);
    if (wallOpens) expect(opened.open).toBeGreaterThan(shut.open + 3);
    else expect(opened.open).toBeGreaterThanOrEqual(shut.open);
    // at the start the note is there too: it is about the way, not about where the scope is
    await page.locator('.endonasal .chip', { hasText: 'Back to the start' }).click();
    await expect(first).toHaveText(new RegExp(`^In 2\\.0 mm \\(the way is open to ${opened.open.toFixed(1).replace('.', '\\.')} of ${opened.of} mm\\)$`));
    expect(g.external).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

// UI-13: the endonasal view's endoscope and the pieces taken away were in no link (57 % of the picture differed)
for (const model of ['skullbase', 'skullbase-v1']) {
  test(`links (${model}): the endonasal view's endoscope and the pieces taken away are in the link`, async ({ page }) => {
    const g = guard(page);
    type Endo = { side: string; depth: number; yaw: number; pitch: number; roll: number; big: boolean; removed: string[] };
    const endo = () => page.evaluate(() => (window as unknown as { __atlas: { state(): { endo?: Endo } } }).__atlas.state().endo ?? null);
    const param = (k: string) => new URL(page.url()).hash.split('?')[1]?.split('&').map((kv) => kv.split('=')).find(([key]) => key === k)?.[1] ?? null;
    const sliders = page.locator('.endonasal .scope-range span');
    const taken = page.locator('.endonasal .chip', { hasText: 'taken away' });
    // opened plain, the view's own start goes into the link once the sinus is loaded
    await open(page, `./${model}/#/atlas?g=endonasal`);
    await expect.poll(endo, { timeout: 30_000 }).toEqual({ side: 'R', depth: 2, yaw: 0, pitch: 0, roll: 0, big: true, removed: [] });
    await expect.poll(() => param('sc')).toBe('R%2C2%2C0%2C0%2C0');
    expect(param('rm')).toBeNull();
    // a link's: the other nostril, further in, turned and rolled, its picture the inset, two pieces gone (and an id
    // that is no piece dropped)
    await open(page, `./${model}/#/atlas?g=endonasal&sc=L,9,6,-4,20&ev=3d&rm=face,septa,nothing`);
    await expect(taken).toHaveCount(2, { timeout: 30_000 });
    await expect(page.locator('.endonasal .chip[aria-pressed="true"]', { hasText: 'Left nostril' })).toHaveCount(1);
    await expect(sliders).toHaveText([/^In 9\.0 mm/, /^Turned to the side 6°/, /^Up or down -4°/, /^View rotated 20°/]);
    await expect.poll(endo).toEqual({ side: 'L', depth: 9, yaw: 6, pitch: -4, roll: 20, big: false, removed: ['face', 'septa'] });
    await expect.poll(() => param('rm')).toBe('face%2Csepta');
    expect(param('ev')).toBe('3d');
    // moving the scope and putting a piece back change the link, without the page being drawn again for the scope
    await page.locator('.viewer-host canvas').focus();
    await page.keyboard.press('s');
    await expect.poll(() => param('sc')).toBe('L%2C8%2C6%2C-4%2C20');
    await taken.nth(1).click();
    await expect.poll(() => param('rm')).toBe('face');
    // another view and Back: the scope and the piece as they were left
    const left = page.url();
    await page.locator('.grp-chips .chip', { hasText: 'Cranial floor' }).click();
    await settle(page);
    expect(await endo()).toBeNull();
    expect(param('sc')).toBeNull();
    await page.goBack();
    await expect.poll(() => page.url()).toBe(left);
    await expect(taken).toHaveCount(1);
    await expect(sliders.first()).toHaveText(/^In 8\.0 mm/);
    expect(g.external).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

// UI-14: the open legend lay on the model. On the view (the default) it can be minimised from its title, the skull
// base's nerves and arteries fold under their group, and the picture moves right by half the legend's width; beside the
// view (View options) it is a column left of the stage on a wide screen (src/ui/legendbox.ts)
const viewShift = (page: Page) => page.evaluate(() => {
  const c = (window as unknown as { __atlas: { viewer: { camera: { view: { enabled: boolean; offsetX: number } | null } } } }).__atlas.viewer.camera;
  return c.view?.enabled ? -c.view.offsetX : 0;
});
const legendPrefs = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('atlas-view-prefs') ?? '{}'));
/** the shift an open legend on the view asks for: half its width, limited to the room beside the framed square */
async function legendShiftWanted(page: Page): Promise<number> {
  const [b, st] = await Promise.all([page.locator('.stage .legend-box').boundingBox(), page.locator('.stage').boundingBox()]);
  return Math.max(0, Math.min(b!.width / 2, (st!.width - Math.min(st!.width, st!.height)) / 2));
}

test('legend on the view: minimised from its title and remembered, groups folded, the picture moved to leave it room', async ({ page }) => {
  const g = guard(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, './skullbase/#/atlas?g=floor');
  const box = page.locator('.stage .legend-box');
  await expect(box).toHaveJSProperty('open', true);
  await expect(page.locator('.legend-dock')).toHaveCount(0);
  // six group rows; the twelve nerves one button away, and the focus stays on it
  await expect(page.locator('.legend3d li')).toHaveCount(6);
  const fold = page.locator('.legend3d .lg-fold');
  await expect(fold).toHaveAttribute('aria-label', 'Show the 12 nerves one by one');
  await fold.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.legend3d li.lg-sub')).toHaveCount(12);
  await expect(page.locator('.legend3d .lg-fold')).toHaveAttribute('aria-expanded', 'true');
  expect(await page.evaluate(() => document.activeElement?.classList.contains('lg-fold'))).toBe(true);
  // the picture's centre is moved right by half the legend's width, as far as the stage has room beside the square the
  // camera frames the model in (the review of 2026-11-30, R1-2: src/ui/legendbox.ts legendShift)
  await expect.poll(async () => Math.abs(await viewShift(page) - await legendShiftWanted(page))).toBeLessThan(1.5);
  expect(await viewShift(page)).toBeGreaterThan(50);
  // minimised from its title: no shift, and remembered after a reload
  await box.locator('summary').click();
  await expect(box).toHaveJSProperty('open', false);
  await expect.poll(() => viewShift(page)).toBe(0);
  await expect.poll(async () => (await legendPrefs(page)).legendShut).toBe(true);   // (saved on the toggle event, a moment later)
  await open(page, './skullbase/#/atlas?g=floor');
  await expect(page.locator('.stage .legend-box')).toHaveJSProperty('open', false);
  await page.locator('.stage .legend-box summary').click();
  await expect(page.locator('.stage .legend-box')).toHaveJSProperty('open', true);
  await expect.poll(async () => (await legendPrefs(page)).legendShut).toBe(false);   // (saved on the toggle event, a moment later)
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('legend beside the view: chosen in View options, on a wide screen only, remembered', async ({ page }) => {
  const g = guard(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await open(page, './tracts/');
  await page.locator('.view-settings-btn').click();
  await expect(page.locator('#set-legend-float')).toBeChecked();
  await page.locator('#set-legend-dock').check();
  await page.keyboard.press('Escape');
  const docked = async () => {
    await expect(page.locator('.atlas')).toHaveClass(/legend-docked/);
    await expect(page.locator('.legend-dock .legend-box')).toHaveCount(1);
    const [d, s] = await Promise.all([page.locator('.legend-dock').boundingBox(), page.locator('.stage').boundingBox()]);
    expect(Math.abs(d!.x + d!.width - s!.x)).toBeLessThan(2);    // the stage starts where the column ends
    await expect.poll(() => viewShift(page)).toBe(0);
  };
  await docked();
  await expect.poll(async () => (await legendPrefs(page)).legend).toBe('dock');
  await open(page, './skullbase/#/atlas?g=floor');
  await docked();
  // a narrower window keeps the legend on the view, and the choice comes back when it is wide again
  await page.setViewportSize({ width: 1100, height: 800 });
  await expect(page.locator('.legend-dock')).toHaveCount(0);
  await expect(page.locator('.stage .stage-bottom .legend-box')).toHaveCount(1);
  await page.setViewportSize({ width: 1440, height: 900 });
  await docked();
  // back on the view
  await page.locator('.view-settings-btn').click();
  await page.locator('#set-legend-float').check();
  await page.keyboard.press('Escape');
  await expect(page.locator('.legend-dock')).toHaveCount(0);
  await expect(page.locator('.atlas')).not.toHaveClass(/legend-docked/);
  await expect(page.locator('.stage .stage-bottom .legend-box')).toHaveCount(1);
  await expect.poll(() => viewShift(page)).toBeGreaterThan(50);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

test('phone: the legend starts closed on the view, whatever a desktop chose @mobile', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('atlas-view-prefs', JSON.stringify({ legend: 'dock', legendShut: false })));
  await open(page, './skullbase/#/atlas?g=floor');
  await expect(page.locator('.legend-dock')).toHaveCount(0);
  await expect(page.locator('.stage .legend-box')).toHaveJSProperty('open', false);
  expect(await viewShift(page)).toBe(0);
});

test('the open legend covers under a tenth of the model in each section’s opening view (1440 × 900)', async ({ page }) => {
  test.setTimeout(600_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const shares: Record<string, number> = {};
  for (const p of ['dbs/', 'tracts/', 'skullbase/', 'skullbase-v1/', 'skullbase-ct/', 'cortex/', 'spine/', 'brainstem/', 'ventricles/', 'vascular/']) {
    await open(page, `./${p}`);
    await expect(page.locator('.stage .legend-box')).toHaveJSProperty('open', true);
    await page.waitForTimeout(500);   // (the shift follows the legend's width once its rows are in)
    // In the DBS section the model is counted without the faint whole-brain shell (the owner's decision of 6 December
    // 2026): the shell fills the stage with or without a legend (a quarter to a half of it lies beyond the stage's edges
    // with no legend at all), so any box lies on it; what the view draws as content (the nuclei, the targets, the
    // tracts, the cortical areas) is what the legend must leave clear. The 10 % limit and every other section are as
    // they were.
    const shares1 = await page.evaluate((withoutShell) => {
      type Item = { nodes: Record<string, { visible: boolean } | undefined> };
      const v = (window as unknown as { __atlas: { viewer: { scene: { background: { getHexString(): string } }; camera: unknown; items: Map<string, Item>; renderer: { render(s: unknown, c: unknown): void }; invalidate(): void } } }).__atlas.viewer;
      const cv = document.querySelector<HTMLCanvasElement>('.viewer-host canvas')!;
      const W = cv.width, H = cv.height, k = W / cv.clientWidth;
      const c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
      // (the shell taken out of one frame drawn here, and put back)
      const shell = withoutShell ? Object.values(v.items.get('cortex')?.nodes ?? {}).filter((n) => n?.visible) : [];
      for (const n of shell) n!.visible = false;
      if (withoutShell) v.renderer.render(v.scene, v.camera);
      const g2 = c2.getContext('2d')!; g2.drawImage(cv, 0, 0);
      for (const n of shell) n!.visible = true;
      if (withoutShell) v.invalidate();
      const d = g2.getImageData(0, 0, W, H).data;
      const hex = v.scene.background.getHexString();
      const bg = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
      const cr = cv.getBoundingClientRect(), lr = document.querySelector('.legend-box')!.getBoundingClientRect();
      const x0 = (lr.left - cr.left) * k, x1 = (lr.right - cr.left) * k, y0 = (lr.top - cr.top) * k, y1 = (lr.bottom - cr.top) * k;
      // the model: what differs clearly from the background (the faint shells drawn for context mostly do not; the DBS
      // section's whole brain does in places, and is taken out above)
      let model = 0, under = 0;
      for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) {
        const i = (y * W + x) * 4;
        if (Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) < 60) continue;
        model++;
        if (x >= x0 && x < x1 && y >= y0 && y < y1) under++;
      }
      return { share: model ? under / model : 0, model, shell: shell.length };
    }, p === 'dbs/');
    shares[p] = shares1.share;
    // (something is counted, and in the DBS section the shell was there to take out)
    expect(shares1.model, `${p}: the model's pixels`).toBeGreaterThan(500);
    if (p === 'dbs/') expect(shares1.shell, 'dbs/: the whole-brain shell’s halves taken out of the count').toBeGreaterThan(0);
  }
  if (process.env.LEGEND_SHARES) (await import('node:fs')).writeFileSync(process.env.LEGEND_SHARES, JSON.stringify(shares, null, 1));
  for (const [p, s] of Object.entries(shares)) expect(s, `${p}: the share of the model under the legend`).toBeLessThan(0.1);
});

// UI-20 and the roadmap's section 3: a text version of the 3D view, for a reader who cannot use the canvas
test('the text version of the view: reached from the keyboard, it names exactly what the view draws, under headings', async ({ page }) => {
  const g = guard(page);
  for (const url of ['./tracts/', './skullbase/#/atlas?g=floor', './dbs/']) {
    await open(page, url);
    // the third stop from the top of the page, a link that opens it
    await page.locator('body').focus();
    for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
    await expect(page.locator(':focus')).toHaveText('Text version of this view');
    await page.keyboard.press('Enter');
    const dlg = page.locator('dialog.textview');
    await expect(dlg).toHaveJSProperty('open', true);
    await expect(dlg.locator('h2')).toBeFocused();
    await expect(dlg.locator('h2')).toHaveText(/^Text version: .+/);
    expect(await dlg.locator('h3').count(), url).toBeGreaterThan(0);
    // exactly the structures drawn: the viewer's own list, by name
    const [listed, drawn] = await Promise.all([
      dlg.locator('.textview-list > li > strong').allTextContents(),
      page.evaluate(() => {
        const v = (window as unknown as { __atlas: { viewer: { shownIds(): string[]; nameOf(id: string): string | null } } }).__atlas.viewer;
        return v.shownIds().map((id) => v.nameOf(id) ?? id);
      }),
    ]);
    // (a name shared by a landmark on each side is one line with a count: "Apex of petrous part (2)")
    expect([...new Set(listed.map((n) => n.replace(/ \(\d+\)$/, '')))].sort(), url).toEqual([...new Set(drawn)].sort());
    await page.keyboard.press('Escape');
    await expect(dlg).toHaveJSProperty('open', false);
  }
  // definitions where the section has them (the tracts' summaries), and from the help dialog too
  await open(page, './tracts/');
  await page.locator('.help-btn').click();
  await page.locator('dialog.help button', { hasText: 'a text version of this view' }).click();
  await expect(page.locator('dialog.textview')).toHaveJSProperty('open', true);
  await expect(page.locator('dialog.textview .textview-list > li').first()).toContainText(': ');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// the audit's roadmap, section 3: a teaching tour, an ordered list of the site's own views with a sentence each
test('a teaching tour: started from its approach, played through with Next and Previous, held in the link, left with Escape', async ({ page }) => {
  const g = guard(page);
  await open(page, './skullbase/#/atlas?g=transsylvian');
  await page.locator('.tour-start').click();
  const card = page.locator('.tour-card');
  await expect(card).toContainText('The pterional approach in six steps');
  await expect(card.locator('.tour-step')).toHaveText('Step 1 of 6: The craniotomy');
  await expect.poll(() => new URL(page.url()).hash).toMatch(/tour=pterional&ts=1/);
  // each step: its view (the selection in the link) and its sentence, with its source
  const sels = ['sb_appr_pterional__removed', 'sb_appr_pterional__ridge', 'br_insula', 'sb_middle_cerebral_artery_m2_segment', 'tb_optic_nerve_ii', 'sb_superficial_middle_cerebral_vein'];
  for (let i = 0; i < 6; i++) {
    await expect(card.locator('.tour-step')).toContainText(`Step ${i + 1} of 6`);
    await expect.poll(() => new URL(page.url()).hash).toContain(`sel=${sels[i]}`);
    expect(new URL(page.url()).hash).toContain(`ts=${i + 1}`);
    await expect(card.locator('a').first()).toBeVisible();     // its source
    if (i < 5) {
      await card.locator('[data-tour="next"]').click();
      await expect(card.locator('[data-tour="next"]')).toBeFocused();
    }
  }
  // the fifth step lifted the frontal lobe: the sliders came with it
  expect(new URL(page.url()).hash).toContain('lf=100');
  await card.locator('[data-tour="prev"]').click();
  await expect(card.locator('.tour-step')).toHaveText('Step 5 of 6: Lifting the frontal lobe');
  // a link opens the tour at its step, after a reload too
  await open(page, `./skullbase/${new URL(page.url()).hash}`);
  await expect(page.locator('.tour-card .tour-step')).toHaveText('Step 5 of 6: Lifting the frontal lobe');
  // Escape leaves it, the view stays
  await page.locator('.tour-card [data-tour="next"]').focus();
  await page.keyboard.press('Escape');
  await expect(page.locator('.tour-card')).toHaveCount(0);
  await expect.poll(() => new URL(page.url()).hash).not.toContain('tour=');
  expect(new URL(page.url()).hash).toContain('sel=tb_optic_nerve_ii');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// module plan A3 (the owner's decisions of 26 November 2026): trigeminal neuralgia's two views, the microvascular
// decompression and the percutaneous route, on v3 only (the percutaneous route taken off v1 on 1 December 2026: Härtel's
// axis cannot be drawn on Z-Anatomy's bone), from pipeline/skullbase_trigeminal.py's measurements
type TnPose = { position: number[]; target: number[] };
type TnAngles = { fromVerticalDeg: number; medialDeg: number; backwardDeg: number };
type TnFile = {
  mvd: null | { camera: TnPose; cisternalMm: number; arteries: { name: string; toRootMm: number }[] };
  needle: {
    outer: number[]; tip: number[]; crossing: number[]; angles: TnAngles; tipBeyondCrossingMm: number; views: { along: TnPose; overview: TnPose };
    impression: { liftMm: number; runMm: number; tipFromPorusMm: number; tipFromCaveMm: number; axis: { angles: TnAngles; toNeedleDeg: number } };
  };
};
const tnFile = (prefix: string) => JSON.parse(readFileSync(new URL(`../../src/data/generated/${prefix}-trigeminal.json`, import.meta.url), 'utf8')) as TnFile;
const tnCam = (page: Page) => page.evaluate(() => (window as unknown as { __atlas: { state(): { cam: { pos?: number[]; tgt?: number[] } } } }).__atlas.state().cam);
/** a distance as the page prints it (fmtMm in src/ui/widgets.ts rounds half up: 3.65 → 3.7, where toFixed(1) gives 3.6) */
const tnMm = (n: number) => (Math.round(n * 10) / 10).toFixed(1);
const tnNear = (a: number[] | undefined, b: number[], mm: number) => !!a && Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < mm;
/** the needle's parts the viewer draws now (ui/skullbase-needle.ts) */
const needleParts = (page: Page) => page.evaluate(() => {
  type O = { userData?: { drawn?: string }; visible: boolean; parent: O | null };
  const v = (window as unknown as { __atlas: { viewer: { scene: { traverse: (f: (o: O) => void) => void } } } }).__atlas.viewer;
  let n = 0;
  v.scene.traverse((o) => { if (o.userData?.drawn === 'tn_needle' && o.visible) n++; });
  return n;
});
async function textVersion(page: Page): Promise<string> {
  await page.locator('.skip-text').evaluate((a) => (a as HTMLElement).click());
  const dlg = page.locator('dialog.textview');
  await expect(dlg).toHaveJSProperty('open', true);
  const t = await dlg.innerText();
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveJSProperty('open', false);
  return t;
}

test('trigeminal neuralgia (v3): the decompression opens inside the posterior fossa, the cerebellum drawn back, with its card and read-out', async ({ page }) => {
  const g = guard(page);
  const T = tnFile('sbv3');
  await open(page, './skullbase/#/atlas?g=trigeminal_mvd');
  const morph = (name: string) => page.evaluate((n) => {
    type M = { morphTargetInfluences?: number[]; morphTargetDictionary?: Record<string, number>; visible: boolean };
    const v = (window as unknown as { __atlas: { viewer: { scene: { traverse: (f: (o: M) => void) => void } } } }).__atlas.viewer;
    let m = -1;
    v.scene.traverse((o) => { const i = o.morphTargetDictionary?.[n]; if (o.visible && i !== undefined && o.morphTargetInfluences) m = Math.max(m, o.morphTargetInfluences[i]); });
    return m;
  }, name);
  expect(await morph('retrosigmoid')).toBe(1);
  await expect(page.locator('#sb-m-retrosigmoid')).toHaveCount(1);
  // the camera exactly where the pipeline measured it, aimed at the root entry zone
  await expect.poll(async () => tnNear((await tnCam(page)).pos, T.mvd!.camera.position, 0.2)).toBe(true);
  expect(tnNear((await tnCam(page)).tgt, T.mvd!.camera.target, 0.2)).toBe(true);
  await expect(page.locator('.grp-chips[aria-label="Surgical views"] .chip[aria-pressed="true"]')).toHaveText('Trigeminal neuralgia: microvascular decompression');
  // the panel lists the nerve, the arteries beside it and the nerves below it first
  await expect(page.locator('.sb-focus .sb-item')).toHaveText(['Trigeminal nerve (V)', 'Superior cerebellar artery (fitted course)', 'Superior cerebellar artery', 'Facial nerve (VII)', 'Vestibulocochlear nerve (VIII)']);
  const card = page.locator('.pane:not([hidden]) article.card').last();
  for (const t of ['Trigeminal neuralgia and the root entry zone', 'The offending vessel', 'The superior petrosal vein', 'The decompression', 'Outcomes', 'Care points',
    'How the craniotomy is drawn (the retrosigmoid approach’s)', 'Not shown']) await expect(card.locator('dt', { hasText: t }).first()).toBeVisible();
  const readout = card.locator('[data-measured="tnRoot"]');
  await expect(readout).toContainText('Measured on this model');
  await expect(readout).toContainText(`${tnMm(T.mvd!.cisternalMm)} mm along the nerve`);
  await expect(readout).toContainText('The camera sits inside the posterior fossa');
  // (the measured distance, from the report: 2.7 mm before the tentorium refit of 29 November 2026, 1.3 after it)
  const sca = T.mvd!.arteries.find((a) => a.name === 'Superior cerebellar artery (fitted course)')!;
  await expect(readout).toContainText(`Superior cerebellar artery (fitted course): ${tnMm(sca.toRootMm)} mm from the root`);
  // the root entry zone, labelled on the right
  await expect(page.locator('.sb-item[data-id="lm_root_entry_zone_of_the_trigeminal_nerve_r"]')).toHaveCount(1);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

for (const [dir, prefix, model] of [['skullbase', 'sbv3', 'v3']] as const) {
  test(`trigeminal neuralgia (${model}): the percutaneous route draws its needle, looks along it, hides it and lists it`, async ({ page }) => {
    const g = guard(page);
    const T = tnFile(prefix);
    const n = T.needle;
    await open(page, `./${dir}/#/atlas?g=trigeminal_percutaneous`);
    expect(await needleParts(page)).toBe(3);
    await expect.poll(async () => tnNear((await tnCam(page)).pos, n.views.overview.position, 0.2)).toBe(true);
    const card = page.locator('.pane:not([hidden]) article.card').last();
    await expect(card.locator('h2')).toHaveText('Trigeminal neuralgia: percutaneous route');
    const readout = card.locator('[data-measured="tnNeedle"]');
    await expect(readout).toContainText('Bone crossed from the outer end to the tip: 0.0 mm');
    await expect(readout).toContainText('in front of the bony ear canal at the height of the articular eminence');
    // the needle's direction, as the file gives it
    await expect(readout).toContainText(`tilted ${tnMm(n.angles.medialDeg)}° toward the midline seen from the front and ${tnMm(n.angles.backwardDeg)}° backward seen from the side`);
    {
      // Härtel's axis (the review of 30 November 2026, F1): the tip just above the trigeminal impression's middle, near the
      // porus and not at the cave landmark; the drawn line checked against the axis from the bone point itself
      const imp = n.impression;
      await expect(readout).toContainText(`The line from its tip (${tnMm(imp.liftMm)} mm above the middle of the trigeminal impression) to where it crosses the foramen ovale: ${tnMm(n.tipBeyondCrossingMm)} mm`);
      await expect(readout).toContainText(`half-way along the ${tnMm(imp.runMm)} mm over which the nerve crosses the petrous apex`);
      await expect(readout).toContainText(`The tip lies ${tnMm(imp.tipFromPorusMm)} mm from the porus trigeminus and ${tnMm(imp.tipFromCaveMm)} mm from the Meckel’s cave landmark`);
      await expect(readout).toContainText(`is tilted ${tnMm(imp.axis.angles.medialDeg)}° toward the midline and ${tnMm(imp.axis.angles.backwardDeg)}° backward, and the drawn line, its tip lifted off the bone, lies ${tnMm(imp.axis.toNeedleDeg)}° from it`);
      expect(n.angles.backwardDeg).toBeGreaterThan(40);
      await expect(card).toContainText('above the middle of the trigeminal impression, out through the centre of the right foramen ovale');
      await expect(card).not.toContainText('from its tip at Meckel’s cave');
    }
    await expect(card.locator('[data-measured="tnOvale"]')).toContainText('The foramen as drawn');
    await expect(card.locator('[data-measured="tnOvale"]')).toContainText('As the CT itself shows it');
    // looking along the needle: the camera on its line, below the foramen, aimed at the crossing, and the link keeps it
    await card.locator('button[data-tn="along"]').click();
    await settle(page);
    await expect.poll(async () => tnNear((await tnCam(page)).pos, n.views.along.position, 0.2)).toBe(true);
    const cam = await tnCam(page);
    expect(tnNear(cam.tgt, n.crossing, 0.2)).toBe(true);
    const d = n.tip.map((x, k) => x - n.outer[k]);
    const len = Math.hypot(...d);
    const w = cam.pos!.map((x, k) => x - n.outer[k]);
    const along = (w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / len;
    expect(Math.hypot(...w.map((x, k) => x - (d[k] / len) * along))).toBeLessThan(0.5);
    await expect.poll(() => new URL(page.url()).hash).toMatch(/[?&]c=-?\d/);
    await card.locator('button[data-tn="overview"]').click();
    await settle(page);
    await expect.poll(async () => tnNear((await tnCam(page)).pos, n.views.overview.position, 0.2)).toBe(true);
    // the text version lists it, drawn by rule
    const text = await textVersion(page);
    expect(text).toContain('Drawn by rule');
    expect(text).toContain('Needle path (drawn by rule)');
    // the legend's eye hides it (hid=tn_needle), and a link with it opens hidden
    const row = page.locator('.legend3d li', { hasText: 'Needle path (drawn by rule)' });
    await expect(row).toHaveCount(1);
    await row.locator('.eye').evaluate((b) => (b as HTMLElement).click());
    await expect.poll(() => new URL(page.url()).hash).toContain('hid=tn_needle');
    expect(await needleParts(page)).toBe(0);
    await open(page, `./${dir}/#/atlas?g=trigeminal_percutaneous&hid=tn_needle`);
    expect(await needleParts(page)).toBe(0);
    expect(await textVersion(page)).not.toContain('Needle path');
    expect(g.external).toEqual([]);
    expect(g.errors).toEqual([]);
  });
}

test('trigeminal neuralgia (v1): the surgical views have neither view’s chip, a link to either falls back with the note, and its Sources page says why', async ({ page }) => {
  const g = guard(page);
  await open(page, './skullbase-v1/#/atlas?g=retrosigmoid');
  const chips = page.locator('.grp-chips[aria-label="Surgical views"] .chip');
  await expect(chips.filter({ hasText: 'Retrosigmoid approach' })).toHaveCount(1);
  for (const [id, name] of [['trigeminal_mvd', 'microvascular decompression'], ['trigeminal_percutaneous', 'percutaneous route']] as const) {
    await expect(page.locator(`.chip[data-v="${id}"]`), id).toHaveCount(0);
    await expect(chips.filter({ hasText: name }), id).toHaveCount(0);
  }
  await expect(page.locator('.chip', { hasText: 'Trigeminal neuralgia' })).toHaveCount(0);
  await expect(page.locator('.link-note')).toHaveCount(0);
  // a link to either opens the default view instead, with the page's note on what the link named; no needle is drawn
  await open(page, './skullbase-v1/#/atlas');
  const dflt = (await page.evaluate(() => (window as unknown as { __atlas: { state(): { grp: string } } }).__atlas.state().grp));
  for (const id of ['trigeminal_mvd', 'trigeminal_percutaneous']) {
    await open(page, `./skullbase-v1/#/atlas?g=${id}`);
    expect(new URL(page.url()).hash, id).not.toContain(`g=${id}`);
    expect(await page.evaluate(() => (window as unknown as { __atlas: { state(): { grp: string } } }).__atlas.state().grp), id).toBe(dflt);
    const note = page.locator('.link-note');
    await expect(note, id).toBeVisible();
    await expect(note, id).toContainText(`the view “${id}”, which this section does not have: the nearest view is shown instead`);
    expect(await needleParts(page), id).toBe(0);
    await expect(page.locator('.legend3d li', { hasText: 'Needle path' }), id).toHaveCount(0);
    await expect(page.locator('button[data-tn]'), id).toHaveCount(0);
  }
  // (as the model chips make it from v3's view: the view, its camera and the hidden needle carried over)
  await open(page, './skullbase-v1/#/atlas?g=trigeminal_percutaneous&h=R&hid=tn_needle');
  await expect(page.locator('.link-note')).toContainText('the view “trigeminal_percutaneous”');
  expect(await textVersion(page)).not.toContain('Needle path');
  await open(page, './skullbase-v1/#/sources');
  const why = page.locator('#trigeminal');
  await expect(why).toContainText('There is no microvascular decompression view on this model');
  await expect(why).toContainText('There is no percutaneous route view on this model: Härtel’s axis runs from the trigeminal impression on the petrous apex through the foramen ovale');
  await expect(why).toContainText('about 12.6 mm above its petrous apex, and no straight line from the apex below it through the foramen ovale clears the bone. Skull base v3 shows the view.');
  await expect(why.locator('p')).toHaveCount(2);
  await expect(page.locator('body')).not.toContainText('The percutaneous route’s needle');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// module plan A5 (the owner's decisions of 26 November 2026): tonsillar herniation on skull base v3, the shape drawn by
// rule as copies for its view only (pipeline/skullbase_v3_herniation.py); its slider an illustration, not a simulation
type HnPose = { position: number[]; target: number[] };
type HnFile = { tonsillar: { mcraeLengthMm: number; tonsilTips: { full: Record<'L' | 'R', { belowLineMm: number }> }; copies: { id: string; replaces: string }[]; cameras: { sagittal: HnPose; posterior: HnPose } } };
const hnFile = () => JSON.parse(readFileSync(new URL('../../src/data/generated/sbv3-herniation.json', import.meta.url), 'utf8')) as HnFile;
/** where the view puts a camera of the report's: 1.6 times as far back along its line of sight (herniation.ts hnPose) */
const hnPos = (p: HnPose) => p.target.map((x, k) => x + (p.position[k] - x) * 1.6);

// the brain herniation view is shelved (HERNIATION_SHELVED, the owner's decision of 14 December 2026): an old link opens
// the default view, nothing of it is listed, and the page has no error; the tests below run again when it is turned back
test('skull base v3: the shelved herniation view is not listed, and an old link to it opens the default view without an error', async ({ page }) => {
  test.skip(!HERNIATION_SHELVED, 'the view is back');
  const g = guard(page);
  const fetched: string[] = [];
  page.on('request', (r) => { if (/hn_tonsillar|hn_mcrae/.test(r.url())) fetched.push(r.url()); });
  await open(page, './skullbase/#/atlas?g=herniation_tonsillar&to=100');
  expect(new URL(page.url()).hash).not.toContain('herniation_tonsillar');
  await expect(page.locator('.grp-chips[aria-label="Herniation"]')).toHaveCount(0);
  await expect(page.locator('#sb-m-tonsillar')).toHaveCount(0);
  await expect(page.getByText('Tonsillar herniation')).toHaveCount(0);
  await page.keyboard.press('?');
  await expect(page.locator('dialog.help')).not.toContainText('Herniation view');
  expect(fetched).toEqual([]);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

(HERNIATION_SHELVED ? test.skip : test)('tonsillar herniation (v3): opens at full with its slider called an illustration, the copies for the parts, its card, the view from behind and the link', async ({ page }) => {
  const g = guard(page);
  const H = hnFile().tonsillar;
  const hash = () => decodeURIComponent(new URL(page.url()).hash);
  const drawn = async (id: string) => Object.values((await drawnSides(page, id)) ?? {}).some(Boolean);
  const weight = () => page.evaluate(() => {
    type M = { morphTargetInfluences?: number[]; morphTargetDictionary?: Record<string, number>; visible: boolean };
    const v = (window as unknown as { __atlas: { viewer: { scene: { traverse: (f: (o: M) => void) => void } } } }).__atlas.viewer;
    let m = -1;
    v.scene.traverse((o) => { const i = o.morphTargetDictionary?.tonsillar; if (o.visible && i !== undefined && o.morphTargetInfluences) m = Math.max(m, o.morphTargetInfluences[i]); });
    return m;
  });
  await open(page, './skullbase/#/atlas?g=herniation_tonsillar');
  await expect(page.locator('.grp-chips[aria-label="Herniation"] .chip[aria-pressed="true"]')).toHaveText('Tonsillar herniation');
  // the slider at full, its label saying it is an illustration; the link says so
  const slider = page.locator('#sb-m-tonsillar');
  await expect(slider).toHaveValue('100');
  await expect(page.locator('label[for="sb-m-tonsillar"]')).toHaveText('Tonsillar herniation (illustration, not a simulation) (X)');
  await expect(slider).toHaveAttribute('aria-valuetext', '100 % of the illustrated shape');
  await expect(page.locator('.open-slider')).toContainText('An illustration, not a simulation');
  expect(await weight()).toBe(1);
  expect(hash()).toContain('to=100');
  // the copies drawn in place of their parts, McRae's line with them; the left half cut away
  for (const c of H.copies) {
    expect(await drawn(c.id), c.id).toBe(true);
    expect(await drawn(c.replaces), c.replaces).toBe(false);
  }
  for (const id of ['hn_mcrae_line', 'pf_medulla', 'sb_vertebral_artery', 'tb_anterior_inferior_cerebellar_artery', 'tb_glossopharyngeal_nerve_ix', 'tb_hypoglossal_nerve_xii']) expect(await drawn(id), id).toBe(true);
  await expect(page.locator('#sb-section')).toBeChecked();
  await expect(page.locator('.sb-focus .sb-item')).toHaveText(['Tonsil of cerebellum', 'Medulla oblongata', 'Posterior inferior cerebellar artery (fitted course)', 'Vertebral artery', 'McRae’s line (basion to opisthion)']);
  // the camera from the left, where the pipeline placed it
  await expect.poll(async () => tnNear((await tnCam(page)).pos, hnPos(H.cameras.sagittal), 0.2)).toBe(true);
  // the card: the sourced sections, the read-out measured on this model, how the shape is drawn
  const card = page.locator('.pane:not([hidden]) article.card').last();
  await expect(card.locator('.eyebrow')).toHaveText('Herniation');
  await expect(card.locator('h2')).toHaveText('Tonsillar herniation');
  for (const t of ['What moves', 'The signs and why', 'How far: the line and the thresholds', 'The foramen magnum and its vessels', 'Lumbar puncture',
    'How the shape is drawn', 'McRae’s line', 'Not shown']) await expect(card.locator('dt', { hasText: t }).first()).toBeVisible();
  await expect(card).toContainText('Olaru 2024');
  const readout = card.locator('[data-measured="hnTonsillar"]');
  await expect(readout).toContainText('Measured on this model');
  await expect(readout).toContainText(`${H.mcraeLengthMm.toFixed(1)} mm`);
  await expect(readout).toContainText(`the left ${H.tonsilTips.full.L.belowLineMm.toFixed(1)} mm below it`);
  await expect(readout).toContainText('No point of the moved copies enters the bone as drawn');
  await expect(card).toContainText('no triangle of the moved tonsils, hemispheres or vermis turns over');
  await expect(card.locator('button[data-hn="posterior"]')).toHaveText('View from behind and below');
  await expect(card).toContainText('not a simulation');
  // from behind and below, the cut off; back to the side, the cut on
  await card.locator('button[data-hn="posterior"]').click();
  await settle(page);
  await expect.poll(async () => tnNear((await tnCam(page)).pos, hnPos(H.cameras.posterior), 0.2)).toBe(true);
  await expect.poll(hash).toContain('sec=0');
  await expect(page.locator('#sb-section')).not.toBeChecked();
  await page.locator('.pane:not([hidden]) article.card').last().locator('button[data-hn="sagittal"]').click();
  await settle(page);
  await expect.poll(async () => tnNear((await tnCam(page)).pos, hnPos(H.cameras.sagittal), 0.2)).toBe(true);
  await expect.poll(hash).not.toContain('sec=0');
  // its key takes the shape back to rest, and the link keeps it there after a reload
  await page.locator('.stage canvas').first().focus();
  await page.keyboard.press('x');
  await settle(page);
  await expect.poll(hash).toContain('to=0');
  await expect(slider).toHaveValue('0');
  expect(await weight()).toBe(0);
  await page.reload();
  await settle(page);
  await expect(page.locator('#sb-m-tonsillar')).toHaveValue('0');
  expect(await weight()).toBe(0);
  // a link part-way
  await open(page, './skullbase/#/atlas?g=herniation_tonsillar&to=40');
  await expect(page.locator('#sb-m-tonsillar')).toHaveValue('40');
  expect(await weight()).toBeCloseTo(0.4, 5);
  // the text version lists the line; the help lists the key
  expect(await textVersion(page)).toContain('McRae’s line (basion to opisthion)');
  await page.keyboard.press('?');
  await expect(page.locator('dialog.help')).toContainText('Herniation view: tonsillar herniation (illustration, not a simulation) (on / off)');
  await page.keyboard.press('Escape');
  // no other view draws a copy
  await open(page, './skullbase/#/atlas?g=telovelar');
  for (const c of H.copies) expect(await drawn(c.id), c.id).toBe(false);
  expect(await drawn('hn_mcrae_line')).toBe(false);
  // nor through a link's sel=
  for (const id of ['pf_tonsil__hn_tonsillar', 'hn_mcrae_line']) {
    await open(page, `./skullbase/#/atlas?g=telovelar&sel=${id}`);
    expect(await drawn(id), id).toBe(false);
  }
  // v1 has no herniation view: its link opens the default view
  await open(page, './skullbase-v1/#/atlas?g=herniation_tonsillar&to=100');
  expect(new URL(page.url()).hash).not.toContain('g=herniation_tonsillar');
  await expect(page.locator('.grp-chips[aria-label="Herniation"]')).toHaveCount(0);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// The trigeminal ganglion redrawn (December 2026): a crescent of the published size fitted to the three divisions'
// published lengths (pipeline/skullbase_v3_base.py, trigeminal()), instead of a 28 mm hook through three origins. The fit
// cannot meet all three lengths on this CT: the page states each drawn length beside the published mean, per side, and
// says where the drawn ganglion lies. The percutaneous needle is drawn to 30 mm below the foramen (it was 40), and its
// texts give the room round the line as measured.
test('skull base v3: the ganglion’s card and the Sources page state the fit’s lengths; the needle’s texts its length and its room', async ({ page }) => {
  const g = guard(page);
  type Division = { foramen: string; publishedMm: number; drawnMm: number; residualMm: number };
  const fit = JSON.parse(readFileSync(new URL('../../src/data/generated/sbv3-fit.json', import.meta.url), 'utf8')) as {
    trigeminal: Record<'R' | 'L', { tiltDeg: number; divisions: Record<string, Division> }> };
  const signed = (x: number) => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(1)}`;
  await open(page, './skullbase/#/atlas?g=nerves&sel=tb_trigeminal_ganglion');
  const card = page.locator('.card.sel');
  await expect(card.locator('h2')).toHaveText('Trigeminal ganglion');
  // its sourced notes stay (Chaware 2023), and the model's read-out says what is drawn
  await expect(card).toContainText('It lies in a shallow depression at the apex of the petrous temporal bone');
  await openFold(card, 'On this model');
  for (const [sd, name] of [['R', 'right'], ['L', 'left']] as const) {
    const d = fit.trigeminal[sd].divisions;
    await expect(card).toContainText(`${name}: V1 ${d['Ophthalmic nerve (V1)'].drawnMm.toFixed(1)} mm from the ganglion to the superior orbital fissure (published mean 27.4 mm), `
      + `V2 ${d['Maxillary nerve (V2)'].drawnMm.toFixed(1)} mm from the ganglion to the foramen rotundum (published mean 11.2 mm), `
      + `V3 ${d['Mandibular nerve (V3)'].drawnMm.toFixed(1)} mm from the ganglion to the foramen ovale (published mean 4.5 mm); it stands ${Math.round(fit.trigeminal[sd].tiltDeg)}° from level`);
  }
  await expect(card).toContainText('The drawing does not show it in a depression of the apex.');
  await openFold(card, 'Geometry');
  await expect(card).toContainText('a flat crescent of the published mean size (15.39 mm between its horns, 4.39 mm across its middle, 2.54 mm thick; Chaware 2023, 80 sides)');
  await expect(card).toContainText('a drawing choice: no source gives its depth');
  // the Sources page: the rule, and what the fit leaves over, per side
  await page.goto('./skullbase/#/sources');
  const sources = page.locator('main');
  await expect(sources).toContainText('A crescent of this size cannot meet all three on this CT');
  for (const [sd, name] of [['R', 'right'], ['L', 'left']] as const) {
    const d = fit.trigeminal[sd].divisions['Maxillary nerve (V2)'];
    await expect(sources).toContainText(`${name}: V1 `);
    await expect(sources).toContainText(`V2 ${d.drawnMm.toFixed(1)} mm drawn against ${d.publishedMm.toFixed(1)} mm published (${signed(d.residualMm)})`);
  }
  await expect(sources).not.toContainText('the crescent through those three origins');
  // the percutaneous view: 30 mm, and the room as measured, not "drawn that thin"
  const T = tnFile('sbv3') as unknown as { needle: { outerBelowCrossingMm: number; clearanceMm: number } };
  expect(T.needle.outerBelowCrossingMm).toBe(30);
  await open(page, './skullbase/#/atlas?g=trigeminal_percutaneous');
  const perc = page.locator('.pane:not([hidden]) article.card').last();
  await expect(perc).toContainText(`out through the centre of the right foramen ovale to ${T.needle.outerBelowCrossingMm} mm below it`);
  await openFold(perc, 'How the needle is drawn');
  await expect(perc).toContainText(`The bone as drawn leaves ${T.needle.clearanceMm} mm of room round the line at its tightest.`);
  await expect(perc).toContainText('a little wider than its room in the bone as drawn');
  await expect(perc).not.toContainText('that thin');
  await expect(perc.locator('[data-measured="tnNeedle"]')).toContainText(`from there to its outer end: ${T.needle.outerBelowCrossingMm.toFixed(1)} mm`);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// ---------------------------------------------------------------------------------------------------------------------
// The review of 30 November 2026 (.claude/review-opus-2026-11-30/FINDINGS.md): F2 and R1. One test a finding, so that a
// failure names the fix it guards.

/** A cortex structure as the viewer draws it now: its look and the sides shown ("primary R"). */
const ctxDrawn = (page: Page, id: string) => page.evaluate((sid) => {
  const v = (window as unknown as { __atlas: { viewer: { items: Map<string, { look?: string; role?: string | null; nodes: Record<string, { visible: boolean } | undefined> }> } } }).__atlas.viewer;
  const it = v.items.get(sid);
  return it ? `${it.look ?? it.role} ${(['L', 'R'] as const).filter((sd) => it.nodes[sd]?.visible).join('')}` : null;
}, id);

// F2: `syn=neglect` alone opened both hemispheres from the left; Right or Both coloured a left-sided syndrome's or
// region's labels on the right under a card that says "On the left hemisphere"
test('review F2, cortex: a syndrome or surgical region is drawn on its own side only: a bare link, the toolbar, H, Reset view and a link’s side', async ({ page }) => {
  const g = guard(page);
  const pressed = (v: string) => page.locator(`[data-hemi="${v}"]`);
  // a bare link opens the right hemisphere for a right-sided syndrome, as its chip does
  await open(page, './cortex/#/atlas?syn=neglect');
  await expect(pressed('R')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => new URL(page.url()).hash).toContain('h=R');
  expect(await ctxDrawn(page, 'ctx_g_pariet_inf_angular')).toBe('primary R');
  await openFold(page.locator('.syn-card'), 'Drawn here');
  await expect(page.locator('.syn-card')).toContainText('On the right hemisphere');
  // its card says under its heading (in sight: not in a folded part, nor only in a tooltip) which dominance its side rests
  // on and how often that holds, with its source: for neglect, spatial attention (the owner's choices of 6 December 2026)
  const attention = 'On the right hemisphere, which is dominant for spatial attention in about 79 % of people, whatever their handedness.';
  await expect(page.locator('.syn-card > h2 + .side-note')).toBeVisible();
  await expect(page.locator('.syn-card .side-note')).toHaveText(`${attention} (Badzakova-Trajkov 2010)`);
  await expect(page.locator('.syn-card .side-note a.src')).toHaveAttribute('href', 'https://doi.org/10.1371/journal.pone.0009682');
  // the figures behind it: a folded part, closed until asked for, one wording on every card that has the line; what a
  // source read reports from an earlier paper is said to be reported there
  const part = page.locator('.syn-card .fold-btn', { hasText: 'Hemispheric dominance' });
  await expect(part).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.syn-card').getByText('Language can also be divided')).toBeHidden();
  await openFold(page.locator('.syn-card'), 'Hemispheric dominance');
  const figures = page.locator('.syn-card dd.fold-body', { hasText: 'Language can also be divided' });
  await expect(figures).toBeVisible();
  for (const clause of [
    'In healthy adults studied with fMRI during speech production, the left hemisphere was dominant for language in about 90–95 % of right-handers and about 80 % of left-handers (Mazoyer 2014, Badzakova-Trajkov 2010); clear right-hemisphere dominance',
    'shifts language towards the right (Carey 2014; as reported in Hamberger 2011).',
    '15 to 22 % of left-handers and other non-right-handers (Mazoyer 2014; the higher figure, from pooled Wada series, as reported in Gerrits 2025), only about half',
    'in 4 of 490 Wada tests (as reported in Tailby 2017).',
    'attention was on the left in 11 of 17 and on the right in none (Villar-Rodriguez 2024).',
    '8–20 % of right hemisphere strokes (as reported in Latarnik 2022), and neglect after about 40–60 % of right and about 20 % (17 to 30 %) of left hemisphere strokes (Cazzoli 2025, Demeyere 2019, Latarnik 2022; partly as reported in these sources).',
  ]) await expect(figures).toContainText(clause);
  const paragraph = (await figures.innerText()).replace(/\s+/g, ' ').trim();
  expect(paragraph).not.toMatch(/second-hand|\[S\d/);
  expect(paragraph.split('. ').length).toBeGreaterThanOrEqual(6);
  // the other choices are off and say why, with the first sentence of the card's line; the H key and Reset view (0)
  // leave the side
  for (const v of ['L', 'both']) {
    await expect(pressed(v)).toBeDisabled();
    await expect(pressed(v)).toHaveAttribute('title', `Hemispatial neglect is shown on the right hemisphere only. ${attention}`);
  }
  await expect(pressed('R')).toBeEnabled();
  for (const key of ['h', 'h', '0']) {
    await page.keyboard.press(key);
    await settle(page);
    await expect(pressed('R')).toHaveAttribute('aria-pressed', 'true');
    expect(await ctxDrawn(page, 'ctx_g_pariet_inf_angular'), `after ${key}`).toBe('primary R');
  }
  // a link's own side does not move a left-sided syndrome or region to the right
  await open(page, './cortex/#/atlas?syn=broca&h=B');
  await expect(pressed('L')).toHaveAttribute('aria-pressed', 'true');
  expect(await ctxDrawn(page, 'ctx_g_front_inf_opercular')).toBe('primary L');
  // a syndrome of language: the language note, each run of sentences followed by its sources, and the same folded part
  const language = ['On the left hemisphere, which is dominant for language in most people: about 87–95 % of right-handers and 64–84 % of left-handers and other non-right-handers, depending on the method and on whether healthy people or patients were studied.',
    'In the rest, language is on the right or on both sides.',
    'In a few people, more often left-handers, speech production and comprehension or reading are on different sides.'];
  const languageLine = `${language[0]} ${language[1]} (Mazoyer 2014, Carey 2014, Badzakova-Trajkov 2010) ${language[2]} (Labache 2020, Villar-Rodriguez 2026)`;
  await expect(page.locator('.syn-card > h2 + .side-note')).toBeVisible();
  await expect(page.locator('.syn-card .side-note')).toHaveText(languageLine);
  for (const v of ['R', 'both']) await expect(pressed(v)).toHaveAttribute('title', `Broca’s aphasia is shown on the left hemisphere only. ${language[0]}`);
  // (the part opened above is open here too: a kind is remembered)
  await expect(page.locator('.syn-card dd.fold-body', { hasText: 'Language can also be divided' })).toBeVisible();
  expect((await page.locator('.syn-card dd.fold-body', { hasText: 'Language can also be divided' }).innerText()).replace(/\s+/g, ' ').trim()).toBe(paragraph);
  await open(page, './cortex/#/atlas?r=operculum&h=R');
  await expect(pressed('L')).toHaveAttribute('aria-pressed', 'true');
  await expect(pressed('R')).toBeDisabled();
  await expect(pressed('R')).toHaveAttribute('title', `Dominant frontal operculum is shown on the left hemisphere only. ${language[0]}`);
  await expect(page.locator('.region-card > h2 + .side-note')).toBeVisible();
  await expect(page.locator('.region-card .side-note')).toHaveText(languageLine);
  expect((await page.locator('.region-card dd.fold-body', { hasText: 'Language can also be divided' }).innerText()).replace(/\s+/g, ' ').trim()).toBe(paragraph);
  expect(await ctxDrawn(page, 'ctx_fn_broca')).toBe('primary L');
  expect(await ctxDrawn(page, 'wm_af')).toMatch(/^(key|alt) L$/);
  // ending it frees the side again
  await page.locator('.region-card .close').click();
  await expect(pressed('both')).toBeEnabled();
  await expect(pressed('both')).toHaveAttribute('title', 'Both hemisphere (H cycles)');
  await pressed('both').click();
  await expect(pressed('both')).toHaveAttribute('aria-pressed', 'true');
  // a syndrome of either side (the field defects) opens on the left and leaves the side free
  await page.locator('.syn-chips .chip[data-v="hemianopia"]').click();
  await expect(pressed('L')).toHaveAttribute('aria-pressed', 'true');
  await expect(pressed('R')).toBeEnabled();
  await pressed('R').click();
  await expect(pressed('R')).toHaveAttribute('aria-pressed', 'true');
  // (of either side: no line on dominance and no folded part)
  await expect(page.locator('.syn-card h2')).toHaveText('Homonymous field defects (occipital)');
  await expect(page.locator('.syn-card .side-note')).toHaveCount(0);
  await expect(page.locator('.syn-card .fold-btn', { hasText: 'Hemispheric dominance' })).toHaveCount(0);
  // the Sources page lists the notes' papers under their own heading
  await page.goto('./cortex/#/sources');
  const sources = page.locator('section.card', { has: page.locator('h2', { hasText: /^Hemispheric dominance$/ }) });
  await expect(sources.locator('ul.refs > li')).toHaveCount(17);
  await expect(sources).toContainText('Mazoyer B, Zago L, Jobard G, Crivello F, Joliot M, Perchey G, et al. Gaussian mixture modeling of hemispheric lateralization for language');
  await expect(sources).toContainText('a figure one of them reports from an earlier paper is said to be reported there');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// R1-1: with the text version open, ArrowDown stepped the spine's level, the endoscope keys moved the endoscope and
// Escape closed the card or the tour behind the dialog
test('review R1-1: with the text version open the keys do not act on the view behind it, and Escape closes the dialog only', async ({ page }) => {
  const g = guard(page);
  const level = () => page.evaluate(() => (window as unknown as { __atlas: { state(): { level: string | null } } }).__atlas.state().level);
  await open(page, './spine/#/atlas?r=cervical&lv=C5');
  await page.locator('.skip-text').evaluate((a) => (a as HTMLElement).click());
  const dlg = page.locator('dialog.textview');
  await expect(dlg).toHaveJSProperty('open', true);
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'ArrowUp']) await page.keyboard.press(key);
  expect(await level()).toBe('C5');
  // Escape closes the dialog; the level's card behind it stays
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveJSProperty('open', false);
  expect(await level()).toBe('C5');
  await expect(page.locator('.card.sel')).toBeVisible();
  // with the dialog closed the keys are the view's again
  await page.keyboard.press('ArrowDown');
  await expect.poll(level).toBe('C6');
  // the same from the help dialog's link to the text version
  await page.locator('.help-btn').click();
  await page.locator('dialog.help button', { hasText: 'a text version of this view' }).click();
  await expect(dlg).toHaveJSProperty('open', true);
  await page.keyboard.press('ArrowDown');
  expect(await level()).toBe('C6');
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveJSProperty('open', false);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// R1-2: the open legend moved the picture's centre right by half its width whatever the window's size; at 1024 × 768 the
// skull left the stage's right edge
test('review R1-2: the legend’s shift stays within the room the stage has: none at 1024 × 768, half the legend’s width on a wide screen', async ({ page }) => {
  const g = guard(page);
  /** the right edge of the square the camera frames the model in, shifted, against the stage's width (px) */
  const framed = () => page.evaluate(() => {
    const st = document.querySelector('.stage')!.getBoundingClientRect();
    const c = (window as unknown as { __atlas: { viewer: { camera: { view: { enabled: boolean; offsetX: number } | null } } } }).__atlas.viewer.camera;
    const shift = c.view?.enabled ? -c.view.offsetX : 0;
    return { right: st.width / 2 + shift + Math.min(st.width, st.height) / 2, width: st.width, shift };
  });
  for (const url of ['./skullbase/', './cortex/']) {
    // a narrower desktop window: the legend is open on the view, the stage is higher than wide, the picture is not moved
    await page.setViewportSize({ width: 1024, height: 768 });
    await open(page, url);
    await expect(page.locator('.stage .legend-box')).toHaveJSProperty('open', true);
    await page.waitForTimeout(500);   // (the shift follows the legend's width once its rows are in)
    expect(await viewShift(page), url).toBe(0);
    // 1280 × 800 and 1440 × 900: as far as the room goes, and the framed square stays on the stage
    for (const size of [{ width: 1280, height: 800 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(size);
      await expect.poll(async () => Math.abs(await viewShift(page) - await legendShiftWanted(page)), { message: `${url} ${size.width}` }).toBeLessThan(1.5);
      const f = await framed();
      expect(f.shift, `${url} ${size.width}`).toBeGreaterThan(0);
      expect(f.right, `${url} ${size.width}`).toBeLessThanOrEqual(f.width + 1);
    }
    // a wide screen: half the legend's width, as before
    await page.setViewportSize({ width: 1920, height: 1080 });
    await expect.poll(async () => Math.abs(await viewShift(page) - (await page.locator('.stage .legend-box').boundingBox())!.width / 2), { message: `${url} 1920` }).toBeLessThan(1.5);
    expect((await framed()).right, `${url} 1920`).toBeLessThanOrEqual((await framed()).width + 1);
    // back in the narrow window the shift goes again (the stage's size is watched, not only the legend's)
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect.poll(() => viewShift(page), { message: `${url} back at 1024` }).toBe(0);
  }
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});


// R1-3: the text version listed only the meshes that had arrived when it was opened, said nothing of the rest and stayed so
test('review R1-3: the text version says when structures are still loading, and is completed when they arrive', async ({ page }) => {
  const g = guard(page);
  // one bone of the cranial floor is held back until released
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  await page.route('**/assets/skullbase-v3/sb_ethmoid_bone.glb*', async (route) => { await gate; await route.continue(); });
  await page.goto('about:blank');
  await page.goto('./skullbase/#/atlas?g=floor');
  // (not `settle`: the view is not complete; wait until the rest is drawn and only the held file is on its way)
  await page.waitForFunction(() => {
    const v = (window as unknown as { __atlas?: { viewer: { loadingNow(): number; shownIds(): string[] } } }).__atlas?.viewer;
    return !!v && v.loadingNow() === 1 && v.shownIds().length > 10;
  }, null, { timeout: 30_000 });
  await page.locator('.skip-text').evaluate((a) => (a as HTMLElement).click());
  const dlg = page.locator('dialog.textview');
  await expect(dlg).toHaveJSProperty('open', true);
  await expect(dlg.locator('h2')).toBeFocused();
  const status = dlg.locator('.textview-status');
  await expect(status).toHaveAttribute('role', 'status');
  await expect(status).toHaveText('Some structures of this view are still loading: the list is completed when they arrive.');
  const names = () => dlg.locator('.textview-list > li > strong').allTextContents();
  const before = await names();
  expect(before).not.toContain('Ethmoid bone');
  expect(before.length).toBeGreaterThan(10);
  // the file arrives: the list is completed in the open dialog, the heading keeps the focus, and the status says so
  release();
  await expect(status).toHaveText('The list is now complete.');
  const after = await names();
  expect(after).toContain('Ethmoid bone');
  // (nothing listed before is lost; the list is now grouped as the legend, which is drawn once everything is here)
  const bare = (n: string) => n.replace(/ \(\d+\)$/, '');
  for (const n of before) expect(after.map(bare), n).toContain(bare(n));
  await expect(dlg.locator('h3', { hasText: /^Bones \(\d+\)$/ })).toHaveCount(1);
  await expect(dlg.locator('h2')).toBeFocused();
  await expect(dlg.locator('h2')).toHaveCount(1);
  // opened again with everything here: no status line
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveJSProperty('open', false);
  await page.locator('.skip-text').evaluate((a) => (a as HTMLElement).click());
  await expect(dlg).toHaveJSProperty('open', true);
  await expect(status).toBeHidden();
  expect(await names()).toEqual(after);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// R1-5: the plan (item 9) asked for the list "grouped as the legend groups it"; it was grouped by look ("Highlighted (40)")
test('review R1-5: the text version is grouped as the legend groups the view, and by part where the legend lists structures one by one', async ({ page }) => {
  const g = guard(page);
  const dlg = page.locator('dialog.textview');
  const titles = async () => (await dlg.locator('h3').allTextContents()).map((t) => t.replace(/ \(\d+\)$/, ''));
  const openText = async () => {
    await page.locator('.skip-text').evaluate((a) => (a as HTMLElement).click());
    await expect(dlg).toHaveJSProperty('open', true);
  };
  // the skull base's legend has a row for each kind (Bones, Nerves, ..., Landmarks): the text version's headings, in its
  // order (a row switched off with its eye draws nothing and has no heading)
  await open(page, './skullbase/#/atlas?g=floor');
  const rows = (await page.locator('.legend3d > li:not(.lg-sub):not(.lg-actions):not(.off) .lg-text').allTextContents()).map((t) => t.replace(/ \(\d+\)$/, ''));
  expect(rows.length).toBeGreaterThan(2);
  expect(rows).toContain('Bones');
  await openText();
  await expect(dlg.locator('.textview-note:not(.textview-status)')).toContainText('grouped as in the legend');
  const got = await titles();
  expect(got.filter((t) => rows.includes(t))).toEqual(rows);
  expect(got).not.toContain('Highlighted');
  // every structure under a legend heading is one the legend's row holds: the bones under Bones
  const bones = await dlg.locator('h3', { hasText: /^Bones \(\d+\)$/ }).locator('xpath=following-sibling::ul[1]/li/strong').allTextContents();
  expect(bones).toContain('Sphenoid bone');
  expect(bones).not.toContain('Optic nerve (II)');
  await page.keyboard.press('Escape');
  // the spine's legend likewise
  await open(page, './spine/');
  const spineRows = (await page.locator('.legend3d > li:not(.lg-actions):not(.off) .lg-text').allTextContents()).map((t) => t.replace(/ \(\d+\)$/, ''));
  await openText();
  expect((await titles()).filter((t) => spineRows.includes(t))).toEqual(spineRows);
  await page.keyboard.press('Escape');
  // the tracts' legend lists its tracts one by one: grouped by the part each plays, and the line says so
  await open(page, './tracts/');
  await openText();
  await expect(dlg.locator('.textview-note:not(.textview-status)')).toContainText('by the part each plays in the view');
  for (const t of await titles()) expect(['Highlighted', 'Alternatives', 'Tracts', 'Cortical areas', 'Marked points', 'Drawn by rule', 'Shown for context']).toContain(t);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// R1-4: `#/atlas?tour=pterional&ts=3` opened the cranial floor under "Step 3 of 6: The Sylvian fissure", and choosing
// another view kept the step's card over it
test('review R1-4: a bare tour link opens its step’s own view, and choosing another view leaves the tour', async ({ page }) => {
  const g = guard(page);
  const hash = () => new URL(page.url()).hash;
  await open(page, './skullbase/#/atlas?tour=pterional&ts=3');
  await expect(page.locator('.tour-card .tour-step')).toHaveText('Step 3 of 6: The Sylvian fissure');
  await expect.poll(hash).toContain('g=transsylvian');
  for (const part of ['sel=br_insula', 'op=100', 'tour=pterional&ts=3']) expect(hash()).toContain(part);
  await expect(page.locator('.grp-chips[aria-label="Surgical views"] .chip[aria-pressed="true"]')).toHaveCount(1);
  await expect(page.locator('.link-note')).toHaveCount(0);
  // a link that names the step and another view keeps its view, without the step's card over it
  await open(page, './skullbase/#/atlas?g=floor&tour=pterional&ts=2');
  await expect(page.locator('.tour-card')).toHaveCount(0);
  expect(hash()).toContain('g=floor');
  expect(hash()).not.toContain('tour=');
  await expect(page.locator('.link-note')).toHaveCount(0);
  // the page's own link (the step's view with what the reader changed in it) is kept as it is
  await open(page, './skullbase/#/atlas?g=transsylvian&op=40&sel=br_insula&tour=pterional&ts=5');
  await expect(page.locator('.tour-card .tour-step')).toHaveText('Step 5 of 6: Lifting the frontal lobe');
  expect(hash()).toContain('op=40');
  // choosing another view leaves the tour: no step card over the other view, no tour in its link
  await page.locator('.grp-chips .chip', { hasText: 'Cranial floor' }).click();
  await expect(page.locator('.tour-card')).toHaveCount(0);
  await expect.poll(hash).toContain('g=floor');
  expect(hash()).not.toContain('tour=');
  // the first skull base model has no tours: the link's tour goes, its view stays
  await open(page, './skullbase-v1/#/atlas?g=floor&tour=pterional&ts=3');
  await expect(page.locator('.tour-card')).toHaveCount(0);
  expect(hash()).not.toContain('tour=');
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// R1-6: after "Take the tour", "Leave the tour" and "Finish" the focus fell to the top of the page (the button pressed
// is gone when the panel is drawn again), and a step was not said to a screen reader (its live region arrived filled)
test('review R1-6: the tour keeps the keyboard’s place after Take the tour, Leave, Finish and Escape, and announces each step', async ({ page }) => {
  const g = guard(page);
  const card = page.locator('.tour-card');
  const inPanel = () => page.evaluate(() => !!document.activeElement?.closest('#panel'));
  await open(page, './skullbase/#/atlas?g=transsylvian');
  // Take the tour: the focus goes to the tour's Next, and the step is announced
  await page.locator('.tour-start').focus();
  await page.keyboard.press('Enter');
  await expect(card.locator('.tour-step')).toHaveText('Step 1 of 6: The craniotomy');
  await expect(card.locator('[data-tour="next"]')).toBeFocused();
  await expect(page.locator('#announcer')).toHaveText('Step 1 of 6: The craniotomy');
  await page.keyboard.press('Enter');
  await expect(card.locator('[data-tour="next"]')).toBeFocused();
  await expect(page.locator('#announcer')).toHaveText('Step 2 of 6: The sphenoid wing');
  // Leave, with the step's structure selected (the view's card, which holds "Take the tour", is folded): its heading
  await card.locator('[data-tour="leave"]').focus();
  await page.keyboard.press('Enter');
  await expect(card).toHaveCount(0);
  await expect(page.locator(':focus')).toHaveText(/^About /);
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('SUMMARY');
  expect(await inPanel()).toBe(true);
  // Leave, with nothing selected: "Take the tour" itself
  await open(page, './skullbase/#/atlas?g=transsylvian');
  await page.locator('.tour-start').click();
  await page.locator('.card.sel .close').click();
  await expect(card).toHaveCount(1);
  await card.locator('[data-tour="leave"]').focus();
  await page.keyboard.press('Enter');
  await expect(card).toHaveCount(0);
  await expect(page.locator('.tour-start')).toBeFocused();
  // Finish, at the last step
  await open(page, './skullbase/#/atlas?tour=pterional&ts=6');
  await expect(card.locator('[data-tour="next"]')).toHaveText('Finish');
  await card.locator('[data-tour="next"]').focus();
  await page.keyboard.press('Enter');
  await expect(card).toHaveCount(0);
  expect(await inPanel()).toBe(true);
  // Escape, with the focus in the tour's card
  await open(page, './skullbase/#/atlas?tour=pterional&ts=4');
  await card.locator('[data-tour="prev"]').focus();
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  expect(await inPanel()).toBe(true);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// R1-7: "Measure positions from here" drew the panel again and the focus fell to the top of the page
test('review R1-7: "Measure positions from here" keeps the focus, there and back', async ({ page }) => {
  const g = guard(page);
  await open(page, './skullbase/#/atlas?g=floor&sel=lm_foramen_ovale_r');
  const btn = page.locator('.from-here');
  await btn.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.url()).toContain('fr=lm_foramen_ovale_r');
  await expect(btn).toHaveAttribute('aria-pressed', 'true');
  await expect(btn).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.url()).not.toContain('fr=');
  await expect(btn).toHaveAttribute('aria-pressed', 'false');
  await expect(btn).toBeFocused();
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// R1-8: the saved image's legend printed each row's whole text, the fold button's arrow with it: "Nerves (12)▸"
test('review R1-8: the saved image’s legend prints the rows’ names without the disclosure arrows', async ({ page }) => {
  const g = guard(page);
  // (what the figure writes on its canvas is noted as it is written)
  await page.addInitScript(() => {
    const w = window as unknown as { __written: string[] };
    w.__written = [];
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (this: CanvasRenderingContext2D, text: string, x: number, y: number, max?: number) {
      w.__written.push(String(text));
      if (max === undefined) fill.call(this, text, x, y); else fill.call(this, text, x, y, max);
    };
  });
  await open(page, './skullbase/#/atlas?g=floor');
  await expect(page.locator('.legend3d .lg-fold').first()).toHaveText('▸');
  // the folded group's row on screen: its name, then the fold button's arrow
  const row = page.locator('.legend3d li', { has: page.locator('.lg-fold') }).first();
  const name = (await row.locator('.lg-text').innerText()).trim();
  expect(name).toMatch(/^Nerves \(\d+\)$/);
  expect((await row.textContent()) ?? '').toContain('▸');
  const btn = page.locator('.tbtn', { hasText: 'Save image' });
  const panel = page.locator('.fig-panel');
  await btn.click();
  await panel.locator('input[data-k="legend"]').check();
  await panel.locator('input[name="fig-size"][value="1x"]').check();
  await page.evaluate(() => { (window as unknown as { __written: string[] }).__written.length = 0; });
  await Promise.all([page.waitForEvent('download'), panel.locator('.fig-save').click()]);
  const written = await page.evaluate(() => (window as unknown as { __written: string[] }).__written);
  expect(written).toContain(name);
  expect(written.filter((t) => /[▸▾]/.test(t))).toEqual([]);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// R1-10: the ventricles' half of "the position read-out measured from a chosen landmark" looked at the list's value
// only; no read-out was read
test('review R1-10: the ventricles’ read-out is measured from the landmark a link names', async ({ page }) => {
  const g = guard(page);
  await open(page, './ventricles/#/atlas?g=ventricles&fr=lm_bregma');
  await expect(page.locator('select[data-k="from"]')).toHaveValue('lm_bregma');
  const box = (await page.locator('.viewer-host canvas').boundingBox())!;
  const words = /^From Bregma\s+([\d.]+ mm (right|left)|0 mm across) · ([\d.]+ mm (in front|behind)|0 mm front to back) · ([\d.]+ mm (above|below)|0 mm up or down) · [\d.]+ mm in a straight line$/;
  const pointed = async () => {
    for (const [fx, fy] of [[0.5, 0.5], [0.45, 0.55], [0.55, 0.45], [0.5, 0.6], [0.6, 0.5], [0.4, 0.4]]) {
      await page.mouse.move(box.x + box.width * fx, box.y + box.height * fy);
      const t = await page.locator('.readout').innerText();
      if (t.startsWith('From Bregma')) return t;
    }
    return '';
  };
  await expect.poll(pointed).toMatch(words);
  // kept over a reload
  await page.reload();
  await settle(page);
  expect(new URL(page.url()).hash).toContain('fr=lm_bregma');
  await expect.poll(pointed).toMatch(words);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// R1-10: the plan's measure for the folded notice (item 1) is a stage at least 40 px taller on the skull base; the
// phone test asks for 25 at the test phone's width. At the plan's own size (375 × 812) the gain was measured as 51 px
test('review R1-10, phone: at 375 × 812 the skull base’s stage is at least 40 px taller with the notice folded @mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await open(page, './skullbase/');
  const notice = page.locator('aside.disclaimer[aria-label="Notice"]');
  const stage = page.locator('.stage');
  await expect(notice.locator('.disc-short')).toBeVisible();
  const folded = (await stage.boundingBox())!.height;
  await notice.getByRole('button', { name: 'More' }).click();
  await expect(notice.locator('.disc-full')).toBeVisible();
  await expect.poll(async () => folded - (await stage.boundingBox())!.height).toBeGreaterThanOrEqual(40);
});

// R1-11 (minor): a link's `fr=` naming a landmark the section does not have was dropped without a word
test('review R1-11: a landmark a link names for the read-out and the section does not have is said under the header', async ({ page }) => {
  const g = guard(page);
  for (const url of ['./skullbase/#/atlas?g=floor&fr=lm_nothing_here', './ventricles/#/atlas?g=ventricles&fr=lm_nothing_here']) {
    await open(page, url);
    await expect(page.locator('.link-note'), url).toContainText('the landmark “lm_nothing_here”');
    expect(new URL(page.url()).hash, url).not.toContain('fr=');
  }
  // a landmark the section has: nothing is said
  await open(page, './ventricles/#/atlas?g=ventricles&fr=lm_bregma');
  await expect(page.locator('.link-note')).toHaveCount(0);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// R1-11 (minor): a legend that started closed in a small window, the window since made larger, was opened by any
// change in View options ("Fade the rest")
test('review R1-11: changing another setting in View options does not open a closed legend', async ({ page }) => {
  const g = guard(page);
  // too low for the legend to start open (it starts open from 900 × 700)
  await page.setViewportSize({ width: 1100, height: 660 });
  await open(page, './skullbase/#/atlas?g=floor');
  const box = page.locator('.stage .legend-box');
  await expect(box).toHaveJSProperty('open', false);
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(box).toHaveJSProperty('open', false);
  await page.locator('.view-settings-btn').click();
  await page.locator('#set-fade-others').check();
  await expect.poll(async () => (await legendPrefs(page)).fadeOthers).toBe(true);
  await expect(box).toHaveJSProperty('open', false);
  await page.locator('#set-fade-others').uncheck();
  await expect(box).toHaveJSProperty('open', false);
  await page.keyboard.press('Escape');
  // its own title still opens it, and a legend minimised in View options' sense is still followed: minimised here,
  // it stays so through another setting's change
  await box.locator('summary').click();
  await expect(box).toHaveJSProperty('open', true);
  await box.locator('summary').click();
  await expect(box).toHaveJSProperty('open', false);
  await expect.poll(async () => (await legendPrefs(page)).legendShut).toBe(true);
  await page.locator('.view-settings-btn').click();
  await page.locator('#set-fade-others').check();
  await expect(box).toHaveJSProperty('open', false);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// R1-11 (minor): a tour's step took its link's labels, layers, side and hidden structures but kept a measurement
test('review R1-11: a tour’s next step is its whole view: the measurement of the view before does not stay', async ({ page }) => {
  const g = guard(page);
  const hash = () => new URL(page.url()).hash;
  await open(page, './skullbase/#/atlas?g=transsylvian&op=0&lf=0&sr=0&sel=sb_appr_pterional__removed&m=10,20,30,15,25,35&tour=pterional&ts=1');
  await expect(page.locator('.tour-card .tour-step')).toHaveText('Step 1 of 6: The craniotomy');
  expect(hash()).toMatch(/[?&]m=/);
  await page.locator('.tour-card [data-tour="next"]').click();
  await expect.poll(hash).toContain('ts=2');
  expect(hash()).not.toMatch(/[?&]m=/);
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

/** The selection outline's own contribution to the picture: the view drawn as it is and again without the outline's
 * halo and ring (the selection overlays at render orders 7 and 8; the x-ray, 9, stays), compared pixel by pixel. Returns
 * how many pixels the outline changes, how many of those lie deep inside a changed area (every pixel within `r` px also
 * changed: a filled area, not a band round a silhouette), and how many hull overlays there were. */
async function outlineFootprint(page: Page, r: number): Promise<{ changed: number; filled: number; hulls: number }> {
  return page.evaluate((r) => {
    type O = { renderOrder: number; visible: boolean };
    const v = (window as unknown as { __atlas: { viewer: { renderer: { render(s: unknown, c: unknown): void; domElement: HTMLCanvasElement }; scene: unknown; camera: unknown; selOverlays: O[] } } }).__atlas.viewer;
    const cv = v.renderer.domElement;
    const grab = () => {
      v.renderer.render(v.scene, v.camera);
      const c = document.createElement('canvas');
      c.width = cv.width; c.height = cv.height;
      const g = c.getContext('2d')!;
      g.drawImage(cv, 0, 0);
      return g.getImageData(0, 0, c.width, c.height).data;
    };
    const hulls = v.selOverlays.filter((o) => o.renderOrder === 7 || o.renderOrder === 8);
    const a = grab();
    for (const o of hulls) o.visible = false;
    const b = grab();
    for (const o of hulls) o.visible = true;
    v.renderer.render(v.scene, v.camera);
    const w = cv.width, h = cv.height;
    const diff = new Uint8Array(w * h);
    let changed = 0;
    for (let i = 0; i < w * h; i++) {
      const d = Math.max(Math.abs(a[4 * i] - b[4 * i]), Math.abs(a[4 * i + 1] - b[4 * i + 1]), Math.abs(a[4 * i + 2] - b[4 * i + 2]));
      if (d > 40) { diff[i] = 1; changed++; }
    }
    let filled = 0;
    for (let y = r; y < h - r; y++) {
      for (let x = r; x < w - r; x++) {
        if (!diff[y * w + x]) continue;
        let all = true;
        for (let dy = -r; dy <= r && all; dy += 1) for (let dx = -r; dx <= r; dx += 1) if (!diff[(y + dy) * w + x + dx]) { all = false; break; }
        if (all) filled++;
      }
    }
    return { changed, filled, hulls: hulls.length };
  }, r);
}

// Fault 4 (7 December 2026): a see-through outlined structure (the spine's chosen vertebra with a screw, an approach or
// a see-through bone layer) came out charcoal over its whole silhouette: the outline's far side, which nothing of a
// see-through structure hides, filled it; the same in the opening of a solid one that the left/right cut opens. The
// outline must stay a band round the silhouette, as on a closed solid structure.
test('fault 4: the outline of a see-through or cut-open chosen vertebra is a band round its silhouette, not a filled dark area', async ({ page }) => {
  const g = guard(page);
  // (the last: the chosen L4 and its disc solid, opened by the left/right cut: the outline must not fill the openings)
  for (const hash of ['r=lumbar&lv=L4&scr=tt~L~15.8~0~45~6.5~0~0&c=lateral', 'r=cervical&lv=C5&c=coronal&ly=b1:0.30,d1,n1,v1,o0', 'r=lumbar&lv=L4&c=lateral', 'r=lumbar&lv=L4&c=posteriorOblique&cut=R']) {
    await open(page, `./spine/#/atlas?${hash}`);
    const f = await outlineFootprint(page, 6);
    // (the outline is drawn: the vertebra and the disc below it, each in two halves)
    expect(f.hulls, hash).toBeGreaterThan(0);
    expect(f.changed, `${hash}: pixels the outline changes`).toBeGreaterThan(500);
    // a band a few pixels wide has (almost) no pixel with all of a 13 × 13 square round it changed; the filled
    // silhouette had tens of thousands
    expect(f.filled, `${hash}: pixels deep inside what the outline changes`).toBeLessThan(Math.max(200, f.changed * 0.02));
  }
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});

// The face fitted again without the block blanked out of the scan, its brow drawn from the generic model (29 December
// 2026): the Sources page says so with the figures as measured, and so does the frontal bone's card, the whole bone's and
// a craniotomy's cut one, so that nothing passes the brow off as the scanned person's.
test('the face: the Sources page and the frontal bone’s cards say that the brow is the model’s', async ({ page }) => {
  const g = guard(page);
  const F = (JSON.parse(readFileSync(new URL('../../src/data/generated/sbv3-fit.json', import.meta.url), 'utf8')) as {
    skull: { face: { medianBeforeMm: number; medianAfterMm: number; withinBefore: number; withinAfter: number }; joined: { templesMl: number } } }).skull;
  await page.goto('./skullbase/#/sources');
  const main = page.locator('main');
  await expect(main).toContainText('fitted onto this CT without the block blanked out in front of the orbits before the scan was released');
  await expect(main).toContainText(`median distance ${F.face.medianBeforeMm} mm before, ${F.face.medianAfterMm} mm after; `
    + `within 4 mm: ${Math.round(F.face.withinBefore * 100)} % of points before, ${Math.round(F.face.withinAfter * 100)} % after`);
  await expect(main).toContainText('The brow drawn there is the model’s, brought forward by rule to meet the CT’s bone; it is not this person’s.');
  await expect(main).toContainText(`At both temples a narrow gap is filled by rule (about ${F.joined.templesMl.toFixed(1)} ml)`);
  await expect(main).toContainText('Five openings are gaps in the drawing: in the left orbit’s medial wall and floor');
  await expect(main).not.toContainText('Most of the walls drawn by rule');
  for (const hash of ['g=floor&sel=sb_frontal_bone', 'g=transsylvian&sel=sb_appr_pterional__frontal_bone']) {
    await open(page, `./skullbase/#/atlas?${hash}`);
    const card = page.locator('.card.sel');
    await openFold(card, 'Geometry');
    await expect(card, hash).toContainText('The brow is the model’s, not this person’s, and the hollow behind it is not a frontal sinus.');
  }
  expect(g.external).toEqual([]);
  expect(g.errors).toEqual([]);
});
