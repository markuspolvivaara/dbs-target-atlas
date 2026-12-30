import { APPROACH_GEOM, DEFINITIONS, LANDMARKS, SB_MANIFEST, SB_MODEL, V3_FIT } from '../skullbase';
import { APPROACH_REF, APPROACH_REFS, type ApproachClaim } from '../skullbase/approaches';
import { SB_GROUP } from '../skullbase/groups';
import { needleRoomText, TRIGEMINAL } from '../skullbase/trigeminal';
import { HERNIATION, HERNIATION_SHELVED } from '../skullbase/herniation';
import { CISTERNS } from '../skullbase/cisterns';
import { V1_NO_MVD, V1_NO_PERC } from '../skullbase/trigeminal-text';

/** the model's own landmarks, without the points the trigeminal neuralgia views add (described in their own section) */
const OWN_LMS = LANDMARKS.filter((l) => !(TRIGEMINAL?.landmarks ?? []).some((t) => t.id === l.id));
import { KNOSP_GRADES, KNOSP_GRADE_3, KOOS_GRADES, MENINGIOMA_EEA, MENINGIOMA_SITES, TUMOUR_FAMILY, tumourGroupId, type TumourFamily } from '../skullbase/tumours';
import { refLinksFrom } from './reflinks';
import { FORAMEN_REFS } from '../skullbase/foramina';
import { TB_REFS } from '../skullbase/temporal';
import { SB_METHOD_REFS } from '../skullbase/method-refs';
import { h } from './h';
import { linkLicences, UPSTREAM_NOTE } from './licences';

/** Grading, Sources and Credits of the skull-base section. */

const link = (href: string, text: string) => h('a', { href, target: '_blank', rel: 'noopener' }, text);

const refs = (ids: string[]) => refLinksFrom(APPROACH_REF, ids);
const claimList = (cl: ApproachClaim[]) => h('ul', { class: 'evidence' }, ...cl.map((c) => h('li', {}, c.text, ' ', refs(c.refIds))));

/** One grading table: each row drawn in this atlas linked to its view. */
function gradeTable(id: string, title: string, refIds: string[], head: string[], rows: { cells: string[]; view?: string }[], foot?: string, notes: ApproachClaim[] = []) {
  const drawn = (g: string) => h('a', { class: 'drawn-tag', href: `#/atlas?g=${g}`, title: `Open the view: ${SB_GROUP.get(g)?.name ?? g}` }, 'drawn here');
  return h('section', { class: 'card', id },
    h('h3', {}, title, ' ', refs(refIds)),
    h('div', { class: 'grade-scroll' },
      h('table', { class: 'grade-table' },
        h('thead', {}, h('tr', {}, ...head.map((x) => h('th', { scope: 'col' }, x)))),
        h('tbody', {}, ...rows.map((r) => {
          const shown = r.view && SB_GROUP.has(r.view) ? r.view : undefined;
          return h('tr', shown ? { class: 'is-drawn' } : {}, ...r.cells.map((x, i) => (i === 0 && (x || shown) ? h('th', { scope: 'row' }, x, shown ? [' ', drawn(shown)] : null) : h('td', {}, x))));
        })))),
    foot ? h('p', { class: 'aside' }, foot) : null,
    notes.length ? claimList(notes) : null);
}

const view = (f: TumourFamily, g: string) => tumourGroupId(f, g);

/** How the skull base tumours this atlas draws are graded, what the grades predict and how each site is reached. */
export function skullGradingPage() {
  const el = h('div', { class: 'page wrap grading' });
  const kn = TUMOUR_FAMILY.get('knosp')!, ko = TUMOUR_FAMILY.get('koos')!, me = TUMOUR_FAMILY.get('meningioma')!;
  el.append(
    h('h1', {}, 'Grading'),
    h('p', { class: 'lead' }, `How pituitary adenomas and vestibular schwannomas are graded, what the grades predict, and which approaches suit meningiomas at four sites of the skull base. The rows marked “drawn here” are tumours this atlas draws on its ${SB_MODEL === 'v3' ? 'CT' : 'model'}, by rule; open them from the mark. For teaching: not for diagnosis or planning.`),
    h('h2', {}, 'Pituitary adenoma: cavernous sinus invasion'),
    gradeTable('knosp', 'Knosp grade (revised)', ['knosp1993', 'micko2015', 'araujocastro2021'], ['Grade', 'The adenoma on the coronal section', 'Invasion found at endoscopic surgery', 'Surgical cure', 'Major complications'],
      [...KNOSP_GRADES.slice(0, 3), KNOSP_GRADE_3, ...KNOSP_GRADES.slice(3)].map((g) => ({ cells: [g.id, g.definition, g.invasion, g.cure, g.complications], view: g === KNOSP_GRADE_3 ? undefined : view('knosp', g.id) })),
      'Definitions: Knosp 1993, the revised grades 3A and 3B as Micko 2015 uses them. Invasion: Micko 2015, 137 macroadenomas at endoscopic surgery (grade 0 not studied). Cure and complications: Araujo-Castro 2021, 228 patients after a first endoscopic endonasal operation, 2009–2020 (its outcome table reports complete resection of non-functioning and biochemical cure of functioning adenomas; that series took grades 3–4 as invasive). The lines join the supraclinoid and the intracavernous carotid on the coronal section: the medial tangent along their medial walls, the intercarotid line through their centres, the lateral tangent along their lateral walls.',
      kn.sections.flatMap((x) => x.claims).slice(2)),
    h('h2', {}, 'Vestibular schwannoma'),
    gradeTable('koos', 'Koos grade', ['koos1998', 'gupta2020'], ['Grade', 'Description', 'Approximate size'],
      KOOS_GRADES.map((g) => ({ cells: [g.id, g.definition, g.size], view: view('koos', g.id) })),
      'Grades I and II as Koos 1998 defines them; III and IV, and the sizes, from Gupta 2020’s table. The relation to the brainstem sets the grade; the sizes are those later tables give.', ko.sections.flatMap((x) => x.claims).slice(2)),
    h('h2', {}, 'Skull base meningiomas'),
    gradeTable('meningioma-sites', 'Sites and the approaches listed for them', ['ius2021', 'calvanese2024', 'cuellar2021', 'singh2019', 'hammed2021'], ['Site', 'Share', 'Approaches', 'Drawn in this model’s'],
      MENINGIOMA_SITES.map((x) => ({ cells: [x.name, x.share, x.approaches, `${x.viewName} view`], view: view('meningioma', x.id) })),
      'Approaches: the review’s table (Ius 2021), which collects other series. Shares: from papers that state their denominator (olfactory groove Calvanese 2024, tuberculum sellae Cuellar-Hernandez 2021, petroclival Singh 2019, foramen magnum Hammed 2021); the review’s table gives none.', me.sections.flatMap((x) => x.claims)),
    gradeTable('eea', 'Endoscopic endonasal against transcranial, anterior skull base', ['muskens2018'], ['Site', 'Gross total resection (endonasal / transcranial)', 'Cerebrospinal fluid leak (endonasal / transcranial)'],
      MENINGIOMA_EEA.map((x) => ({ cells: [x.site, x.gtr.join(' / '), x.csf.join(' / ')] })),
      'A meta-analysis of 64 case series (fixed-effects pooled rates); the difference in gross total resection was significant for olfactory groove meningiomas, not for tuberculum sellae ones.'),
    gradeTable('foramen-magnum', 'Foramen magnum meningiomas by their dural insertion', ['bruneau2008'], ['Type', 'Insertion'],
      [{ cells: ['Posterior', 'Behind the dentate ligament'] }, { cells: ['Lateral', 'In front of the dentate ligament'] },
        { cells: ['Anterior', 'In front of the dentate ligament, across the midline'] }],
      'Intradural tumours; the classification also notes the compartment (intradural, extradural or both) and the relation to the vertebral artery.',
      (me.grades.find((g) => g.id === 'foramen_magnum')?.notes ?? []).slice(1)),
  );
  return { el, render() { /* stateless */ } };
}

/** The temporal-bone model's sources: how a real ear was registered into the CT, and the references of its notes. */
type TrigeminalFit = NonNullable<NonNullable<typeof V3_FIT>['trigeminal']>;
/** how the trigeminal ganglion is drawn on v3, with each division's drawn length beside the published mean (a draft:
 * the owner's wording to settle) */
function trigeminalRule(t: TrigeminalFit): string {
  const one = (x: number) => x.toFixed(1);
  const signed = (x: number) => `${x < 0 ? '−' : '+'}${Math.abs(x).toFixed(1)}`;
  const short: Record<string, string> = { 'Ophthalmic nerve (V1)': 'V1', 'Maxillary nerve (V2)': 'V2', 'Mandibular nerve (V3)': 'V3' };
  const sideWords = (sd: 'R' | 'L') => `${sd === 'R' ? 'right' : 'left'}: ` + Object.entries(t[sd].divisions)
    .map(([n, d]) => `${short[n] ?? n} ${one(d.drawnMm)} mm drawn against ${one(d.publishedMm)} mm published (${signed(d.residualMm)})`).join(', ');
  const g = t.R;
  return 'The trigeminal complex is drawn on this CT by rule from published means (Chaware 2023, 80 sides), not traced. '
    + `The ganglion is a flat crescent of the published mean size (${g.lengthMm} mm between its horns, ${g.widthMm} mm across its middle, ${g.thickMm} mm thick), `
    + `its concave margin ${g.hollowMm} mm deep (a drawing choice: no source gives its depth). The mandibular nerve leaves its lateral horn, the maxillary nerve the middle of its convex margin and the ophthalmic nerve its medial horn. `
    + `It is seated on what lies under it, ${g.clearMm} mm off the bone and off this patient’s petrous carotid as traced (it may tilt up to ${g.tiltMaxDeg}° about each of its two axes, and takes the tilt that leaves the least gap under it), with its concave margin towards the porus trigeminus. `
    + 'It is placed where the three divisions’ straight lengths to their foramina as located here come nearest, by least squares, to the published mean lengths (measured with a calliper, so straight). '
    + `A crescent of this size cannot meet all three on this CT, where the superior orbital fissure and the foramen rotundum lie closer together than those means allow; ${sideWords('R')}; ${sideWords('L')}. `
    + 'As drawn the ganglion lies in front of the petrous apex’s upper face, which the root crosses behind it, its hind margin at about the apex’s front edge: on the slope of the sphenoid bone beside the cavernous sinus, whose lateral wall is drawn through its medial margin, and partly over the carotid canal, which has no bony roof under it on this CT '
    + `(the artery lies straight below ${Math.round(100 * t.R.under.carotid)} % of the right and ${Math.round(100 * t.L.under.carotid)} % of the left ganglion with no bone between). `
    + `It stands steeply: ${Math.round(t.R.tiltDeg)}° (right) and ${Math.round(t.L.tiltDeg)}° (left) from level, its medial horn ${one(t.R.medialHornAboveLateralMm)} and ${one(t.L.medialHornAboveLateralMm)} mm higher than its lateral horn. `
    + 'The sensory root runs from where it leaves the side of the fitted pons to the middle of the ganglion’s concave margin. '
    + `The “Meckel’s cave” landmark is the middle of the ganglion’s centre line; it lies ${t.R.movedFromFittedMm} mm (right) and ${t.L.movedFromFittedMm} mm (left) from where the fitted model’s divisions begin.`;
}

function temporalSourcesPage() {
  const el = h('div', { class: 'page wrap' });
  const f = V3_FIT;
  const sides = ['R', 'L'] as const;
  /** the share of a carved course's surface that lay under the skull before it was carved, its two sides as a range */
  const underBefore = (file: string): string => {
    const v = Object.values(f.skull?.cleared?.[file] ?? {}).map((c) => Math.round(100 * c.insideBefore)).sort((a, b) => a - b);
    return v.length ? (v[0] === v[v.length - 1] ? `${v[0]} %` : `${v[0]}–${v[v.length - 1]} %`) : '';
  };
  const sideName = { R: 'Right', L: 'Left' };
  el.append(
    h('h1', {}, 'Sources'),
    h('section', { class: 'card' },
      h('h2', {}, 'How this model is made'),
      h('p', {}, f.skull
        ? 'Bone and the labelled arteries and deep veins: the TopBrain 2025 CT angiogram (case 011), in Skull base v2’s frame (millimetres from the fitted hypophysial fossa). A CT does not show the nerves, and this one blurs the canals of the temporal bone, so its contents come from a real ear.'
        : 'Bone and the labelled arteries and deep veins: the TopBrain 2025 CT angiogram (case 011), the same meshes as Skull base v2, in its frame (millimetres from the fitted hypophysial fossa). A CT does not show the nerves, and this one blurs the canals of the temporal bone, so its contents come from a real ear.'),
      f.skull ? h('p', {}, `The skull is completed beyond the scan (pipeline/skullbase_v3_skull.py). The angiogram is a box around the head that cuts off the front of the forehead, the lower maxillae and parts of the vault, and it resolves the thin facial bones only in pieces. So the Z-Anatomy model, fitted onto this CT without the block blanked out in front of the orbits before the scan was released (scaled ${f.skull.fit.scale}, median distance ${f.skull.fit.warpedMedianMm} mm), stands in where the scan does not reach, and for the face (${f.skull.faceBones.join(', ').toLowerCase()}), except small areas beside the cranium. Its face was first fitted again on its own onto the CT’s facial bone (pairs both ways, an affine map held close to a rotation; median distance ${f.skull.face.medianBeforeMm} mm before, ${f.skull.face.medianAfterMm} mm after; within 4 mm: ${Math.round(f.skull.face.withinBefore * 100)} % of points before, ${Math.round(f.skull.face.withinAfter * 100)} % after), and the whole model again within ${f.skull.edgeFitMm} mm of the scan’s edge (median distance ${f.skull.edge.medianBeforeMm} mm before, ${f.skull.edge.medianAfterMm} mm after). One bone field then gives one surface: the CT’s bone inside the scan, the model beyond it, the CT giving way to the model over the last ${f.skull.blendMm} mm inside the edge, except where the model covers the CT’s own bone on both sides, and the model’s face blended into the CT’s cranium across the sutures over ${f.skull.seamMm} mm. Its surface is taken as Skull base v2 takes the CT’s, with the voxels softened (a Gaussian of about one voxel) so gently sloping surfaces do not show the grid’s steps. On the skull’s outer surface, the walls Skull base v2 draws by rule around enclosed air (which made ridges, and a shelf over the frontal sinus) and the CT’s thin bone (170–400 HU) within 5 mm of them give way to the model as well; the CT’s bone above 400 HU mostly stays there. Further inside the scan, where the skull would have an opening that the scan’s own cranial bone closes, that bone is drawn. Beside the mastoid air cells it is drawn up to the scan’s edge, which also makes the wall there about 1 mm thicker. Elsewhere at the scan’s edge an opening can stay. The blanked block cuts away parts of the brow ridges, the glabella and the nasion. The brow drawn there is the model’s, brought forward by rule to meet the CT’s bone; it is not this person’s. The stepped edge over the right brow is the edge of the blanked block, not anatomy. The hollow behind the brow is not a frontal sinus; it is a gap in the drawing, open towards both orbits through a slot under the brow. The scan does not show the nasal bones, either lower orbital rim, the body of the left cheekbone or the left outer rim, so their position cannot be checked. At both temples a narrow gap is filled by rule (about ${f.skull.joined.templesMl.toFixed(1)} ml); the scan shows soft tissue there. Each bone’s card says how much of it is the model.`,
        f.skull.cleared ? ` Inside the cavernous sinuses the rule that keeps thin bone (170–400 HU next to bone) is not applied: there those voxels are the contrast-filled venous blood${f.skull.thinRuleOutOfSinuses ? ` (${f.skull.thinRuleOutOfSinuses.droppedMl} ml)` : ''}. And the skull is carved round the maxillary and abducens nerves (0.5 mm beyond their surface), the oculomotor nerve and the petrosal sinuses (0.3 mm), which are routed and laid on the CT’s thinner bone: before it was carved, ${underBefore('tb_maxillary_nerve_v2')} of V2’s surface, ${underBefore('tb_abducens_nerve_vi')} of VI’s and ${underBefore('tb_oculomotor_nerve_iii')} of III’s lay under the bone shown. Where the bone is thick they now run in a canal of their own (V2 in the foramen rotundum), where it is thin in a groove; the carving keeps 1 mm off the air sinuses’ walls.` : '',
        ' Five openings are gaps in the drawing: in the left orbit’s medial wall and floor, in the right orbit’s lateral floor, and a small one deep in each orbit beside the inner end of the inferior orbital fissure. The scan shows bone in much of each, part of it thin.') : null,
      h('p', {}, 'The OpenEar library holds eight cadaver temporal bones, imaged by cone-beam CT and micro-slicing and segmented at 0.125 mm (Sieber et al. 2019). Each was registered onto each temporal bone of this CT (pipeline/skullbase_v3.py): a rotation, shift and one scale that make the specimen’s bone, blurred to the CT’s resolution, correlate best with the CT’s bone within 14 mm of the labyrinth. The search tries 1500 rotations, the specimen as it is and mirrored, and refines the best twelve, starting from the labyrinth picked by hand on the CT’s slices. Specimen ALPHA fitted best: its structures were then carried into the CT with that transform, so they stay consistent with each other as they were in that ear (the facial nerve in its canal, the stapes in the oval window). The left ear is ALPHA mirrored.'),
      h('table', { class: 'coords' },
        h('thead', {}, h('tr', {}, ...['Ear', 'Correlation', 'Scale', 'Canal contents on the CT', 'Carotid on the CT'].map((t) => h('th', {}, t)))),
        h('tbody', {}, ...sides.map((sd) => h('tr', {},
          h('td', {}, sideName[sd] + (f.fit[sd].mirrored ? ' (mirrored)' : '')), h('td', {}, String(f.fit[sd].correlation)), h('td', {}, String(f.fit[sd].scale)),
          h('td', {}, `${f.fit[sd].checksHU['Nerves in the internal acoustic meatus (VII, VIII)']} HU`), h('td', {}, `${f.fit[sd].checksHU['Internal carotid artery (petrous part)']} HU`))))),
      h('p', { class: 'aside' }, 'A check independent of the fit: the CT’s values inside the carried-over structures. The meatus’ contents fall on fluid and nerve (under 100 HU), the carotid on its contrast-filled lumen (about 150–300 HU), not on bone (over 1000 HU).'),
      h('p', {}, 'Cross-check: two other ears, registered the same way, put the same landmarks this far from ALPHA’s:'),
      h('ul', {}, ...sides.flatMap((sd) => Object.entries(f.crossCheck[sd] ?? {}).map(([spec, r]) => h('li', {}, `${sideName[sd]}, ${spec}: `,
        r.failed || !r.distanceMm ? `registration failed (correlation ${r.correlation}); not compared` : Object.entries(r.distanceMm).map(([k, v]) => `${k.toLowerCase()} ${v} mm`).join(', '))))),
      h('p', {}, 'The greater petrosal nerve, which no specimen segments, is drawn by rule from the carried-over geniculate ganglion forwards and medially along this CT’s middle fossa floor, for its published mean length (Nguyen HD 2026, Front Surg, in the list below). The bone over the superior semicircular canal is the CT’s bone surface directly above the carried-over canal’s top.')),
    h('section', { class: 'card' },
      h('h2', {}, 'Cranial nerves, foramina and sinuses'),
      h('p', {}, 'The cranial nerves are routed through this CT (pipeline/skullbase_v3_base.py, skullbase_nerves.py). The Z-Anatomy model fitted onto the CT (Skull base v2) gives each nerve’s course: where it leaves the brainstem and which way it runs. The path drawn is the least-cost path near that course through the CT, where bone costs sixty times more than soft tissue, and air and the vessels’ lumens twenty-five times more. So a nerve keeps to its fitted course in the cisterns, and crosses the skull base through this CT’s own opening nearest to it. Its cisternal course stays approximate (the brainstem is not in the CT). The optic nerves follow TotalSegmentator’s segmentation of them; VII and VIII run to the registered ear’s internal acoustic meatus. At the jugular foramen the sigmoid sinus, the inferior petrosal sinus and the jugular vein as drawn count as vessel lumen for IX, X and XI, and so does each of the three for the others; the accessory nerve is led beside the vagus nerve through the foramen.'),
      h('table', { class: 'coords' },
        h('thead', {}, h('tr', {}, ...['Nerve', 'Bone crossed (R / L)', ...(f.drawnBone ? ['Under the bone as drawn (R / L)'] : []), 'Furthest from the fitted course (R / L)'].map((t) => h('th', {}, t)))),
        h('tbody', {}, ...Object.entries(f.nerves).map(([n, r]) => h('tr', {}, h('td', {}, n),
          h('td', {}, `${r.R.boneCrossedMm} / ${r.L.boneCrossedMm} mm`),
          f.drawnBone ? h('td', {}, f.drawnBone[n] ? `${Math.round(100 * f.drawnBone[n].R.share)} / ${Math.round(100 * f.drawnBone[n].L.share)} % (up to ${Math.max(f.drawnBone[n].R.deepestMm, f.drawnBone[n].L.deepestMm)} mm)` : '—') : '',
          h('td', {}, `${r.R.maxFromFittedMm} / ${r.L.maxFromFittedMm} mm`))))),
      h('p', { class: 'aside' }, '“Bone crossed”: where the 0.5 mm bone mask closes a small canal with a voxel of blurred bone (the right foramen rotundum here), the path may cross it rather than detour through another opening.'
        + (f.drawnBone ? ' “Under the bone as drawn”: the share of the nerve’s surface that lies more than 0.25 mm inside the skull as shown, and the greatest depth. That surface is smoothed from the mask and fuller than it, so a nerve shows under it where it passes a narrow foramen or runs along the bone; the routing does not see the drawn surface. The skull is carved round V2 and VI, so they lie clear of it.' : '')),
      f.trigeminal ? h('p', {}, trigeminalRule(f.trigeminal), ' ',
        'Near the brainstem, the nerves’ fitted courses and the fitted anterior inferior and superior cerebellar arteries follow the posterior fossa fit (the deformation that fits the cerebellum and brainstem into this skull, in full within 6 mm of them, none beyond 16 mm), and the two arteries are then kept just outside the fitted cerebellum and brainstem.') : null,
      h('p', {}, 'Foramina are located from the routes: where a nerve first passes between bone on most sides; the superior orbital fissure where III, IV, V1 and VI run closest together; the jugular foramen from IX, X and XI. The foramen lacerum and the foramen magnum are the cranial floor’s through-holes seen from above; the carotid canal’s outer opening is the top of TotalSegmentator’s internal carotid artery. Independent checks: ',
        `the mandibular nerve leaves ${f.nerveChecks.mandibularNerveToOvaleHoleMm.R} mm (right) and ${f.nerveChecks.mandibularNerveToOvaleHoleMm.L} mm (left) from the foramen ovale hole the floor shows; `,
        `the optic nerve’s route lies ${f.nerveChecks.opticNerveToSegmentationMm.R} mm from TotalSegmentator’s; `,
        `IX–XI pass ${Math.min(...Object.values(f.nerveChecks.jugularNervesToBulbMm.R), ...Object.values(f.nerveChecks.jugularNervesToBulbMm.L))}–${Math.max(...Object.values(f.nerveChecks.jugularNervesToBulbMm.R), ...Object.values(f.nerveChecks.jugularNervesToBulbMm.L))} mm from the jugular bulb (they run beside it).`),
      h('p', {}, 'The sigmoid and transverse sinuses are traced through this CT’s own contrast-filled lumen, from the jugular bulb to the transverse sinus near the midline, along the middle of the enhanced channel: ',
        sides.map((sd) => `${sideName[sd].toLowerCase()} ${Math.round(f.sinuses[sd].inLumenShare * 100)} % of the trace at least 1.5 mm inside the lumen, median radius ${f.sinuses[sd].medianRadiusMm} mm`).join('; '), '. The middle meningeal artery is routed like the nerves, through the foramen spinosum; the cervical carotids and jugular veins are TotalSegmentator’s (headneck_bones_vessels).'),
      h('p', {}, 'Arteries: the circle of Willis and its large branches are TopBrain’s expert labels of this angiogram. This patient’s carotid between the cervical segment and the cavernous one is traced the same way as the sinuses, through its contrast-filled lumen in the carotid canal and over the foramen lacerum: ',
        sides.map((sd) => `${sideName[sd].toLowerCase()} ${Math.round(f.carotids[sd].inLumenShare * 100)} % of the trace at least 1.5 mm inside the lumen, median radius ${f.carotids[sd].medianRadiusMm} mm, a median ${f.carotids[sd].medianFromSpecimenMm} mm from the registered specimen’s carotid`).join('; '),
        '. Branches too small for this CT to show (the lateral striate and pontine branches, the anterior spinal artery) are the fitted Z-Anatomy branches moved to start on this patient’s own parent vessel; the pontine branches and the anterior spinal artery, which run on the brainstem, are then laid onto the fitted brainstem’s surface. The ethmoidal arteries and the accessory meningeal branch are routed from their parent vessel through the CT like the nerves. Their courses are approximate and their cards say so.',
        f.petrosal ? ` The superior and inferior petrosal sinuses are Z-Anatomy’s too, and a CT angiogram does not show them. As fitted they lay inside the petrous bone for ${Math.min(...Object.values(f.petrosal).flatMap((x) => Object.values(x).map((r) => r.inBoneBeforeMm)))} to ${Math.max(...Object.values(f.petrosal).flatMap((x) => Object.values(x).map((r) => r.inBoneBeforeMm)))} mm of their length, so they are laid onto this CT’s bone (pipeline/skullbase_v3_petrosal.py): the superior along the crest of the petrous ridge and on to the sigmoid–transverse junction, the inferior on the bone’s inner surface along its fitted course. The bone is this patient’s, the course along it a model’s.` : '',
        f.fittedCourses ? ' The fitted cerebellar arteries’ courses are resampled every 0.5 mm and their corners rounded (a smoothing along the course of 1.5 mm).' : '')),
    ...(f.brain && APPROACH_GEOM.pterional ? [h('section', { class: 'card', id: 'surgical' },
      h('h2', {}, 'The surgical views: craniotomies and brain'),
      h('p', {}, 'What a craniotomy’s card says of its opening is measured on the bone removed as it is drawn (pipeline/skullbase_v3_approach.py, Removed), after the cut: the area it covers seen face on (along the direction the piece is thinnest), its volume, how near it comes to the anterior clinoid process or to the sinuses. Until November 2026 the cards gave the area of the outline the cut was drawn with and the rule’s own distances, which the cut does not always reach (the outline can lie past the bone, the cut keeps to one bone or stops at the floor, and its smoothed edge takes less).'),
      h('p', {}, 'The right pterional craniotomy is cut out of this CT’s own bone (pipeline/skullbase_v3_approach.py): an outline through four burr holes placed as the sources describe from this side’s own points (the foramen spinosum as found on this CT; the pterion, the frontozygomatic suture’s upper end and a point near the supraorbital notch from the fitted model, the last two located by rule), the keyhole then moved by rule up to the orbital roof’s level, removing along each line of sight the skull’s thickness there, then the lateral sphenoid ridge and the side wall down to the middle fossa floor drilled. A cut bone keeps the CT model’s own surface except within 3 mm of the cut, where the cut bone’s surface is meshed again, so it meets the bones next to it without gaps. ',
        `${APPROACH_GEOM.pterional.removedMl} ml of bone removed.`),
      APPROACH_GEOM.lso ? h('p', {}, 'The right lateral supraorbital (LSO) craniotomy is cut the same way: a frontolateral flap over the orbital roof with one burr hole posteriorly below the temporal line, cut down to the anterior fossa floor and kept to the frontal bone, without drilling the sphenoid ridge. Its outline is placed by hand on this skull; the opening as cut covers ',
        `${APPROACH_GEOM.lso.measured?.faceOnMm2 ?? '?'} mm² seen face on (the mean LSO craniotomy in Cha 2012 is 1275 mm²): ${APPROACH_GEOM.lso.removedMl} ml of bone removed.`) : null,
      APPROACH_GEOM.interhemispheric ? h('p', {}, 'The right parasagittal craniotomy for the interhemispheric view is cut the same way: a flap at the coronal suture from the midline (over the superior sagittal sinus) to the right, its length and width illustrative (the sources describe a right precoronal parasagittal or frontoparietal midline craniotomy without giving its size), the bone on the left of the midline kept. Bregma is placed where this skull’s frontal and parietal bones meet at the midline: ',
        `${APPROACH_GEOM.interhemispheric.removedMl} ml of bone removed.`) : null,
      APPROACH_GEOM.suboccipital ? h('p', {}, 'The midline suboccipital craniotomy for the telovelar view is cut the same way, without the floor rule (its bone is the floor of the posterior fossa): from 10 mm below the internal occipital protuberance (the confluence of the sinuses) down through the posterior rim of the foramen magnum, reaching ' + `${Math.round(APPROACH_GEOM.suboccipital.measured?.leftMm ?? 0)} and ${Math.round(APPROACH_GEOM.suboccipital.measured?.rightMm ?? 0)} mm` + ' to the left and right of the midline at its widest as cut (illustrative), the posterior arch of C1 left. The squama is thin there: ',
        `${APPROACH_GEOM.suboccipital.removedMl} ml of bone removed.`) : null,
      APPROACH_GEOM.retrosigmoid ? h('p', {}, 'The right retrosigmoid craniotomy is placed on this patient’s own sinuses: the transverse and sigmoid sinuses traced through the CT’s contrast-filled lumen, their junction found where the transverse sinus’ lower margin meets the sigmoid sinus’ posterior margin (the keypoint, as Jian 2021, 2022 and 2024 define it) and carried out through the bone. The flap’s upper edge runs 28 mm back along the transverse sinus’ lower margin and its front edge 35 mm down along the sigmoid sinus’ posterior margin, against the sinuses as they describe, straight edges behind and below closing it, its corners rounded: drawn by hand, larger than their keyhole (18–20 × 20–25 mm) to show the anatomy, about the size of the craniotomies in Tang 2025 (a mean 3.8 cm across). Its burr hole 3.5 mm behind and below the keypoint, its edge smoothed like the lateral supraorbital one: ',
        `${APPROACH_GEOM.retrosigmoid.removedMl} ml of bone removed.`) : null,
      APPROACH_GEOM.orbitozygomatic ? h('p', {}, 'The right orbitozygomatic craniotomy is the pterional flap and a second piece (the two-piece craniotomy, Yilmaz 2025): the superolateral orbital rim with the orbital roof behind it, from lateral to the supraorbital notch to just lateral to the frontozygomatic suture, and the zygomatic arch from in front of its root to the zygomatic bone, their extents drawn by rule (illustrative). ',
        `${APPROACH_GEOM.orbitozygomatic.removedMl} ml of bone removed.`) : null,
      APPROACH_GEOM.far_lateral ? h('p', {}, 'The right far lateral craniectomy is a lateral suboccipital one placed on this patient’s own sinuses, from behind the sigmoid sinus to near the midline and down through the foramen magnum’s posterior rim, the posterior third of the occipital condyle drilled (Pai 2018); the atlas is not part of this model, so its hemilaminectomy is not shown. ',
        `${APPROACH_GEOM.far_lateral.removedMl} ml of bone removed.`) : null,
      APPROACH_GEOM.kawase ? h('p', {}, 'The right anterior petrosectomy (Kawase approach) is a temporal flap flush with the middle fossa floor, two thirds of it in front of the external auditory canal (Flores-Justa 2021), and the petrous apex drilled within the rhomboid of four landmarks on this model (Signoretti 2025: the petrous apex, where the greater petrosal nerve meets V3, the geniculate ganglion and the arcuate eminence) down to the inferior petrosal sinus (its height at the same place along the ridge), the ridge and the pyramid behind it taken through to the posterior fossa medial to the porus, kept off the carotid, the cochlea and labyrinth, the meatus and facial nerve, V3 and the ganglion, and the abducens nerve (the margins illustrative). For its view the temporal lobe is drawn held up off the floor, by up to 15 mm over the petrous apex (illustrative). ',
        `${APPROACH_GEOM.kawase.removedMl} ml of bone removed, ${APPROACH_GEOM.kawase.measured?.drilledMl ?? '?'} ml of it from the petrous apex.`) : null,
      APPROACH_GEOM.subtemporal ? h('p', {}, 'The right subtemporal craniotomy is a 5 × 5 cm temporal flap centred front to back over the root of the zygomatic arch (Nakov 2017), its base at the middle fossa floor’s level and cut flush with the floor; the arch’s root is found on the skull from the side, where, going back, the arch last stands free of the squama. Only the wall of the cranial cavity is taken, so the zygoma, its arch and the orbit’s lateral wall stay, and nothing is drilled. Its slider lifts a copy of the temporal lobe drawn in that view only, ',
        `by up to ${APPROACH_GEOM.subtemporal.measured?.liftedMaxMm ?? '?'} mm under the middle of the flap (illustrative); nothing else moves. ${APPROACH_GEOM.subtemporal.removedMl} ml of bone removed.`) : null,
      h('p', {}, 'A CT angiogram does not show the cortex well enough to segment it, so the brain is a template, the Lead-DBS MNI 2009b pial surface (the cortex section’s), fitted into this skull by a smooth deformation (pipeline/skullbase_brain.py, brain_deform.py). The deformation is an affine map plus Gaussian radial basis functions on grids from 18 to 5 mm. It is found by minimising together: the brain’s hull (sulci bridged) ',
        `${f.brain.params.tableGapMm} mm inside the CT’s cranial cavity and never within ${f.brain.params.boneGapMm} mm of bone; every artery and deep vein TopBrain labels outside the cortex; the M2 segments on the insula and the M3 segments in the Sylvian fissure; the falx (Z-Anatomy’s, fitted in v2) and the tentorium (below) outside the cortex; and a penalty wherever the local volume would shrink below 45 % of the overall scale, so that it never folds. The vertices still touching bone or a vessel, under the tentorium or across the falx, are then pushed clear (off the falx sideways, where the falx is), the surface around them following as rigidly as possible (ARAP).`),
      f.brain.tentorium ? h('p', {}, `The tentorium between the cerebrum and the cerebellum is a surface drawn through this CT’s own structures (pipeline/skullbase_v3_tentorium.py): the transverse sinuses traced through their enhanced lumen (${f.brain.tentorium.anchors.transverseSinus} points), the straight sinus as TopBrain labels it (${f.brain.tentorium.anchors.straightSinus}), and the crests of the petrous ridges on the bone (${f.brain.tentorium.anchors.petrousRidge}); between them it is the smoothest sheet through those points (a thin-plate spline, a modelling choice; it passes them within ${f.brain.tentorium.anchorMissMm.max} mm). ${(() => {
          const e = f.brain.tentorium.freeEdge;
          if (!e) return 'Its free edge round the midbrain is Z-Anatomy’s, fitted in v2: a CT does not show it.';
          return `A CT does not show its free edge, so the edge is drawn by rule (${f.brain.tentorium.anchors.freeEdge ?? '?'} points): seen from above, ${e.gapMm} mm outside the midbrain’s cross-section at the edge’s own height, that section taken together with its mirror image so that the notch is centred on the line from its apex to the base of the dorsum sellae; the apex where the vein of Galen ends at the straight sinus, the notch opening round that vein; forward to the anterior clinoid processes, to which the free margin adheres (Rai 2018; the edge is drawn to their tips); beside the midbrain at the height of the incisural plane, from the Galenic venous confluence to the base of the dorsum sellae (Young 2018; ${f.brain.tentorium.anchors.incisuralPlane ?? '?'} points across the notch), lowered by up to ${e.belowPlaneMaxMm.R} mm (right) and ${e.belowPlaneMaxMm.L} mm (left) so as to pass under this CT’s posterior cerebral arteries, basal veins and vein of Galen, which run above the tentorium${f.brain.tentorium.anchors.underVessels ? ` (further from the edge the sheet is held under them at ${f.brain.tentorium.anchors.underVessels} points of their own)` : ''}; and the ridge’s crest raised over the trigeminal nerve where the nerve crosses it, at the porus trigeminus. The notch so drawn is ${e.notchWidestMm} mm wide at its widest and ${e.notchLengthMm} mm long seen from above from the dorsum’s base${e.notchLengthAdlerMm != null ? ` (${e.notchLengthAdlerMm} mm in a straight line from the dorsum’s upper back edge to the apex)` : ''}.`;
        })()} Both fits take the sheet as a wall, the cerebrum’s cavity ending on it from above and the cerebellum’s from below, and both stay out of the transverse and straight sinuses. Z-Anatomy’s fitted tentorium, which the fits used before November 2026, lies ${f.brain.tentorium.fittedAboveTransverseSinusRMm} mm (right) and ${f.brain.tentorium.fittedAboveTransverseSinusLMm} mm (left) above the traced transverse sinuses and ${f.brain.tentorium.fittedBelowStraightSinusMm.median} mm below the straight sinus (up to ${f.brain.tentorium.fittedBelowStraightSinusMm.max} mm).`
        + (f.tentorium ? ` As built, the cerebrum and the cerebellum share ${f.tentorium.overlapMl} ml on a 1 mm grid, and ${Math.round(100 * Math.max(f.tentorium.sinusInCerebrumShare, f.tentorium.sinusInCerebellumShare))} % of those sinuses’ lumen lies inside either.` : '')) : null,
      h('table', { class: 'coords' },
        h('thead', {}, h('tr', {}, ...['Measure', 'Right', 'Left'].map((t) => h('th', {}, t)))),
        h('tbody', {},
          h('tr', {}, h('td', {}, 'M2 centre line to the insula (median)'), h('td', {}, `${f.brain.fit.m2InsulaMedianMmR} mm`), h('td', {}, `${f.brain.fit.m2InsulaMedianMmL} mm`)),
          h('tr', {}, h('td', {}, 'M3 centre line to the fissure’s surfaces (median)'), h('td', {}, `${f.brain.fit.m3FissureMedianMmR} mm`), h('td', {}, `${f.brain.fit.m3FissureMedianMmL} mm`)),
          h('tr', {}, h('td', {}, 'Vertices pushed clear of bone / of a vessel / back across the falx'), ...(['R', 'L'] as const).map((sd) => {
            const c = f.brain!.clear[sd];
            const left = c.inBoneWayAfter + c.inVesselAfter + c.acrossFalxAfter;
            return h('td', {}, `${c.inBoneWayBefore} / ${c.inVesselBefore} / ${c.acrossFalxBefore} (max ${c.maxMovedMm} mm), ${left ? `${left} left` : 'none left'}`);
          })),
          h('tr', {}, h('td', {}, 'This patient’s M1, as TopBrain labels it'), h('td', {}, `${f.brain.m1LengthMm.R} mm`), h('td', {}, `${f.brain.m1LengthMm.L} mm`)))),
      h('p', { class: 'aside' }, `The hull’s distance from its place inside the cavity: median ${f.brain.fit.tableMedianMm} mm. The smallest local volume left is ${Math.round(f.brain.fit.minRelativeVolume * 100)} % of the overall scale, so the deformation does not fold; a few triangles deep in tight sulci touch across (${f.brain.crossedTriangles.R.fitted} right, ${f.brain.crossedTriangles.L.fitted} left).`),
      h('p', {}, `The opening is a shape deformation, not a simulation of the tissue. The lips of the right fissure (the opercular cortex near the brain’s surface) are moved apart, the frontal and parietal ones ${f.brain.params.openFrontalMm} mm up and the temporal ${f.brain.params.openTemporalMm} mm down. The insula, the cortex held against the inner table and the brain beyond ${f.brain.params.openRoiMm} mm do not move; the rest follows as rigidly as possible, with facing banks of other sulci held together. The slider blends the fitted and the opened surfaces.`),
      h('p', {}, `A second shape, on top of the opening, lifts the frontal lobe off the orbital roof as a spatula would hold it: the orbital surface within ${f.brain.params.liftCoreMm} mm of a line over the right orbital roof, from the anterior clinoid process through the orbital part of the frontal bone to behind the orbital rim under the frontal pole (fitted landmarks), raised ${f.brain.params.liftMm} mm (fading out by ${f.brain.params.liftReachMm} mm), the front half of the insula up to ${Math.round(f.brain.params.liftInsulaShare * 100)} % of that, the temporal lobe and the back of the insula still. The second slider adds it; with both at full the shape is the one solved for the two together. The lateral supraorbital view lifts the same way by ${f.brain.params.lsoLiftMm} mm (illustrative), but along its own corridor: from the anterior clinoid process out over the lateral orbital roof to under that craniotomy’s lower edge (fitted landmarks), which lies lateral to the first line, so the first lift would open nothing beneath it.`),
      h('p', {}, `For the interhemispheric view a third shape, from the fitted surface, holds the right hemisphere off the falx as a retractor blade would: the brain moved to the right by ${f.brain.params.interhemisphericMm} mm within ${f.brain.params.interhemisphericFlatMm} mm of the midline, less further out (none ${f.brain.params.interhemisphericReachMm} mm from it), over the craniotomy’s length (fading out ${f.brain.params.interhemisphericFadeMm} mm beyond it), and only above the corpus callosum: nothing below the top of the template’s medial wall (its cut through the callosum), all from ${f.brain.params.interhemisphericAboveCallosumMm} mm above it. So the callosum stays and the medial surface, the cingulate gyrus with it, moves off it. A shift that falls off more slowly than it rises keeps the surface from folding or crossing itself; the few points it would carry out of the cranial cavity are moved back in. The arteries in the fissure stay where the CT shows them.`),
      f.pfossa ? h('p', {}, `For the telovelar view the cerebellum (by lobule), the brainstem and the fourth ventricle are Z-Anatomy’s (one adult, from BodyParts3D), carried onto this CT by v2’s fit of the Z-Anatomy model to the bones (pipeline/skullbase_pfossa_export.py, skullbase_ct.py). That fit follows the bones and left this patient’s basilar and vertebral arteries inside the brainstem, so the contents are fitted again (pipeline/skullbase_pfossa.py) by a smooth deformation of the same kind as the cerebrum’s: their hull ${f.pfossa.params.tableGapMm} mm inside the posterior fossa behind the petrous bones (median error ${f.pfossa.fit.tableMedianMm} mm) and as far under the tentorium${f.pfossa.fit.tentoriumMedianMm !== undefined ? ` (median error ${f.pfossa.fit.tentoriumMedianMm.toFixed(2)} mm; the tentorium counts from the second stage of the fit on, and as a wall in the first)` : ''}, at least ${f.pfossa.params.tableMinMm} mm inside it everywhere, this patient’s basilar, vertebral, posterior cerebral, superior and posterior inferior cerebellar arteries and great cerebral vein (of Galen) outside them (${Math.round(f.pfossa.fit.before.vesselInsideShare * 100)} % of their centre-line points inside before, ${Math.round(f.pfossa.fit.vesselInsideShare * 100)} % after)${f.pfossa.fit.cisternInsideShare !== undefined && f.pfossa.cisternMl !== undefined ? `, this CT’s cisterns outside them as well (the fluid it shows within 8 mm of the posterior fossa’s bone, ${f.pfossa.cisternMl} ml: ${Math.round((f.pfossa.fit.before.cisternInsideShare ?? 0) * 100)} % of its points inside before, ${Math.round(f.pfossa.fit.cisternInsideShare * 100)} % after)` : ''}${f.pfossa.fit.ventricleFluidOutsideShare !== undefined && f.pfossa.ventricleFluidMl !== undefined ? `, the fourth ventricle’s fluid this CT shows inside the model’s fourth ventricle (deep fluid near it, ${f.pfossa.ventricleFluidMl} ml, its upper part: ${Math.round((f.pfossa.fit.before.ventricleFluidOutsideShare ?? 0) * 100)} % of its points outside the ventricle before, ${Math.round(f.pfossa.fit.ventricleFluidOutsideShare * 100)} % after, none further than ${(f.pfossa.fit.ventricleFluidOutsideMaxMm ?? 0).toFixed(1)} mm; the ventricles section draws this ventricle as its fourth)` : ''}, and no folding (smallest local volume ${Math.round(f.pfossa.fit.minRelativeVolume * 100)} % of the overall scale). The ${f.pfossa.clear.inVesselBefore} vertices then still within an artery’s reach and the ${f.pfossa.clear.inBoneBefore} in bone or, of the cerebellum, over the tentorium or in its sinuses were pushed clear, each push spread over its neighbours (${f.pfossa.clear.inVesselAfter} left). The telovelar slider draws each tonsil ${f.pfossa.params.tvMm} mm out to its side and a little up, the rest of its hemisphere following less with distance (none ${f.pfossa.params.tvReachMm} mm from the tonsil), and lifts the nodule and uvula ${f.pfossa.params.tvVermisMm} mm up and back off the roof of the fourth ventricle, the rest of the cerebellum following less with distance (none ${f.pfossa.params.tvVermisReachMm} mm from them). Each shift changes by less than its size over its reach per millimetre, together under 1, so the cerebellum cannot fold; the brainstem, fourth ventricle and arteries stay.${f.pfossa.retrosigmoid ? ` For the retrosigmoid view the same model’s right hemisphere and tonsil are drawn ${f.pfossa.params.rsMm} mm away from the corridor along the back of the petrous bone (from the internal acoustic meatus, the registered ear’s, out through the craniotomy just inside its keypoint), square to it, less with distance (none ${f.pfossa.params.rsReachMm} mm from it), then kept off bone and the arteries: the cerebellum’s points within 4 mm of the corridor go from ${f.pfossa.retrosigmoid.inCorridor.rest} to ${f.pfossa.retrosigmoid.inCorridor.moved}, its nearest point to the meatus from ${f.pfossa.retrosigmoid.meatusToCerebellumMm.rest} to ${f.pfossa.retrosigmoid.meatusToCerebellumMm.moved} mm. The anterior inferior cerebellar artery, which this angiogram does not label, is the Z-Anatomy model’s, carried onto this CT by the skull’s fit and its origin moved onto this patient’s basilar artery (approximate).` : ''}`) : null,
      h('p', {}, 'The middle cerebral artery’s M2 and M3 branches stay where the CT shows them, except where they lie on cortex that is moved: they rise with the frontal and parietal opercula as the fissure opens, and with the frontal lobe and insula as these are lifted (each point the mean movement of that cortex within 3 mm of it, other cortex counted as still).'))] : []),
    ...tnSources(),
    ...hnSources(),
    ...csSources(),
    h('section', { class: 'card' },
      h('h2', {}, 'References'),
      h('p', {}, 'Every sourced note on the cards cites its source; each was checked against the open-access full text where the paper has one, and otherwise against its abstract. (The views’ descriptions and the notes on how something is drawn are the site’s own and cite nothing.)'),
      h('ul', { class: 'refs' }, ...[...new Map([...TB_REFS, ...APPROACH_REFS, ...SB_METHOD_REFS].map((r) => [r.citation, r])).values()].map((r) => h('li', {}, r.citation, ' ', link(r.url, r.url.includes('doi.org') ? 'DOI' : 'Article'), ' · ',
        link(`https://pubmed.ncbi.nlm.nih.gov/${r.pmid}/`, 'PubMed'), ' · ', link(`https://pmc.ncbi.nlm.nih.gov/articles/${r.pmcid}/`, 'full text'))))),
    h('section', { class: 'card' },
      h('h2', {}, 'Definitions'),
      h('p', {}, `The definitions on the cards (${Object.keys(DEFINITIONS).length}) are the Wikipedia texts that Z-Anatomy ships with its model, under CC BY-SA 3.0, shortened to their lead section; they have not been checked against the literature.`)),
  );
  return { el, render() { /* stateless */ } };
}

function temporalCreditsPage() {
  const el = h('div', { class: 'page wrap' });
  const d = SB_MANIFEST.dataset;
  el.append(
    h('h1', {}, 'Credits and licences'),
    h('section', { class: 'card', id: 'openear' },
      h('h2', {}, 'OpenEar library'),
      h('p', {}, h('strong', {}, 'Licence: '), 'CC BY 4.0. Specimen ALPHA’s segmentations (facial nerve, chorda tympani, cochleovestibular nerve, scala tympani, scala vestibuli, malleus, incus, stapes, tympanic membrane, carotid, round window), cross-checked against EPSILON and ZETA.'),
      h('p', {}, 'Sieber D, Erfurt P, John S, Ribeiro dos Santos G, Schurzig D, Sørensen MS, Lenarz T. ', link('https://zenodo.org/records/1473724', 'Zenodo record 1473724'), '.'),
      h('p', { class: 'aside' }, 'Changes made: each segmentation meshed (smoothed, decimated), moved into this CT by the specimen’s registration, mirrored for the left ear; the cochleovestibular nerve shown as the contents of the internal acoustic meatus (it fills the canal); landmarks derived from the facial nerve’s centre line, the stapes and the round window; files converted to compressed glTF.')),
    ...(() => {
      const b = SB_MANIFEST.structures.find((x) => x.category === 'brain');
      return b ? [h('section', { class: 'card', id: 'leaddbs' },
        h('h2', {}, 'Lead-DBS template brain'),
        h('p', {}, h('strong', {}, 'Licence: '), b.licence, '. The surgical view’s brain: the MNI ICBM 2009b pial surface shipped with Lead-DBS, its lobes from the Desikan-Killiany labels and the insula from the Destrieux labels (FreeSurfer’s automatic parcellations of that template), as in the cortex section.'),
        ...b.citation.map((c, i) => h('p', { class: 'cite' }, c, ' ', link(b.citationUrls[i], 'DOI'))),
        h('p', { class: 'aside' }, 'Changes made: surfaces decimated, deformed to fit this CT, pushed clear of its bone and vessels, split by lobe (the medial wall apart), the opened, lifted and retracted shapes of the right hemisphere stored as morph targets; files converted to compressed glTF.'))] : [];
    })(),
    h('section', { class: 'card', id: 'zanatomy' },
      h('h2', {}, 'Z-Anatomy (BodyParts3D)'),
      h('p', {}, h('strong', {}, 'Licence: '), 'CC BY-SA 4.0 (Z-Anatomy), CC BY-SA 2.1 Japan (BodyParts3D). The cranial nerves’ courses (and the middle meningeal artery’s) come from the Z-Anatomy model fitted onto this CT (Skull base v2), rerouted through the CT’s foramina; the telovelar view’s cerebellum (by lobule), brainstem and fourth ventricle are Z-Anatomy’s, fitted into this CT’s posterior fossa (deformed, pushed clear of its arteries and bone, the tonsils’ retraction and the vermis’s lift stored as a morph target); the interhemispheric view’s falx is v2’s fitted one. Adapted versions stay under CC BY-SA with attribution. Definitions: Wikipedia, CC BY-SA 3.0, as shipped with Z-Anatomy.')),
    h('section', { class: 'card', id: 'totalsegmentator' },
      h('h2', {}, 'TotalSegmentator'),
      h('p', {}, 'The optic nerves, cervical internal carotid arteries and internal jugular veins are TotalSegmentator’s segmentations of this CT (tasks head_glands_cavities and headneck_bones_vessels; open models, Apache-2.0). Wasserthal J, et al. Radiol Artif Intell. 2023;5(5):e230024.')),
    h('section', { class: 'card', id: 'topbrain' },
      h('h2', {}, 'TopBrain 2025 CT angiogram'),
      h('p', {}, h('strong', {}, 'Licence: '), 'open use with the source given, non-commercial (commercial use needs the data owner’s permission; University Hospital Zurich). The bone and vessel meshes are Skull base v2’s: see its credits.'),
      h('ul', {}, ...d.attribution.map((a) => h('li', {}, a))),
      h('p', { class: 'aside' }, UPSTREAM_NOTE),
      ...d.citation.map((c, i) => h('p', { class: 'cite' }, c, ' ', link(d.citationUrls[i], 'DOI')))),
    h('section', { class: 'card' },
      h('h2', {}, 'Software'),
      h('p', {}, 'three.js, zod, Vite and glTF-Transform (MIT), meshoptimizer (MIT); scikit-image, SciPy and trimesh for the build. Font: Atkinson Hyperlegible, SIL Open Font License 1.1, self-hosted. The source code is GPL-3.0.')),
  );
  // every licence named on the page links to its text, and every printed address is a link
  linkLicences(el);
  return { el, render() { /* stateless */ } };
}

/** The trigeminal neuralgia views on the Sources page: how their points, the needle and the foramen's measure are drawn
 * (v3); v1 says why it has neither view. */
function tnSources(): HTMLElement[] {
  const T = TRIGEMINAL;
  if (!T) return [];
  const n = T.needle;
  return [h('section', { class: 'card', id: 'trigeminal' },
    h('h2', {}, 'The trigeminal neuralgia views'),
    // (v1 has neither view, and says why)
    ...(!n ? [h('p', {}, V1_NO_MVD), h('p', {}, V1_NO_PERC)] : [
      h('p', {}, 'The root entry zone of the trigeminal nerve (labelled on both sides) is where the nerve as drawn on this CT meets the fitted pons: the centre of the nerve’s end there, each routed nerve being cut where it enters the drawn brainstem (pipeline/skullbase_trigeminal.py). The microvascular decompression view is drawn through the retrosigmoid view’s craniotomy, its camera placed inside the posterior fossa along the petrous ridge, aimed at the root entry zone and clear of everything the view draws with the cerebellum drawn back; its card gives the distances measured from the root.'),
      h('p', {}, `The percutaneous route’s needle is a straight line along Härtel’s trigeminal axis: from ${n.impression.liftMm} mm above the middle of the trigeminal impression out through the centre of the right foramen ovale and ${n.outerBelowCrossingMm} mm on below it, checked clear of the bone along its whole length. The impression’s middle is placed by rule on this CT’s bone (pipeline/skullbase_trigeminal.py): under the trigeminal nerve’s centre line where the nerve crosses the petrous apex, between the apex’s front edge, where the bone falls away to the carotid canal, and its back edge, where it falls away to the posterior fossa, the point of the bone’s surface below the middle of that run. ${needleRoomText(n)}`),
      h('p', {}, 'The foramen ovale is measured in its narrowest section square to its canal, both in the bone field the skull is drawn from and across the CT itself (half-maximum profiles), which shows more of the opening than the bone as drawn.')]))];
}

/** The Sources page's note on the tonsillar herniation view (v3 only): how McRae's line and the shape are drawn. */
function hnSources(): HTMLElement[] {
  const t = HERNIATION?.tonsillar;
  if (!t || HERNIATION_SHELVED) return [];
  return [h('section', { class: 'card', id: 'herniation' },
    h('h2', {}, 'The tonsillar herniation view'),
    h('p', {}, `McRae’s line is drawn from the basion, the clivus’s lowest point, to the opisthion, the point of the foramen magnum’s posterior rim nearest the basion, both found on this CT’s occipital bone as drawn, in a slab along its midline (${t.mcraeLengthMm} mm long here; pipeline/skullbase_v3_herniation.py). Below it means below the plane that holds the line and the left–right axis, measured square to that plane.`),
    h('p', {}, `The shape is an illustration drawn by rule, not a simulation: its amount is chosen (the tonsils’ lowest points ${t.descentMm} mm below McRae’s line at full, or a side as deep as it can go where the bone as drawn cuts its way down first${t.sideDepths ? `: here ${t.sideDepths.L.designMm} mm on the left and ${t.sideDepths.R.designMm} mm on the right` : ''}), not computed from pressure or tissue mechanics. It moves copies of the tonsils, the cerebellar hemispheres, the vermis and the posterior inferior cerebellar arteries, drawn in that view only, each with one shape its slider blends in: the tonsils down along the back of the medulla and against it, the cerebellum round them following less with distance (none ${t.params.reachMm} mm away), every point stopping short of the bone as drawn and of every structure near the copies (${t.params.wallsChecked} meshes: the brainstem, the fourth ventricle, the peduncles, the arteries, veins and nerves), which stay where they are. It is checked at ${t.params.checkedAt.map((x) => `${Math.round(x * 100)} %`).join(', ')} of the slider: no moved point in the bone that was not in it at rest, no structure entered, no triangle of the moved tissue turned over and no two neighbouring points of it coming together, the tonsils never inside the medulla, and the arteries outside the moved tonsils. The view’s card gives the rule and what it costs.`))];
}

/** The Sources page's note on the cisterns view (v3 only): how the three cisterns are taken from the CT. */
function csSources(): HTMLElement[] {
  if (!CISTERNS) return [];
  return [h('section', { class: 'card', id: 'cisterns' },
    h('h2', {}, 'The cisterns view'),
    h('p', {}, 'The three cisterns are taken from this CT (pipeline/skullbase_v3_cisterns.py): what reads as fluid after a 1 mm blur (under 20 HU), inside the cranial cavity and outside the bone, the vessels, the nerves and the fitted brain and brainstem. Voxels darker than −10 HU, streaks from the petrous bones, count as fluid only where most of their neighbours do. A CT does not show the arachnoid membranes, so the borders between the cisterns are rules on the model’s landmarks, each stated on its card; the suprasellar cistern’s top is where the fluid ends on this CT, capped level at the chiasm’s height on this CT (15.48 mm). What runs through each cistern is measured: a structure counts where at least half of a ring of 12 points, 1 mm outside its centre line, lies in the cistern.'))];
}

export function skullSourcesPage() {
  if (SB_MODEL === 'v3') return temporalSourcesPage();
  const el = h('div', { class: 'page wrap' });
  const d = SB_MANIFEST.dataset;
  const urls = [...new Set(Object.values(DEFINITIONS).map((x) => x.url).filter((u): u is string => !!u))].sort();
  el.append(
    h('h1', {}, 'Sources'),
    h('section', { class: 'card' },
      h('h2', {}, 'Anatomy'),
      SB_MODEL === 'ct'
        ? h('p', {}, 'The detailed model: ', h('a', { href: d.url, target: '_blank', rel: 'noopener' }, d.name), '. The bone is the CT’s own surface and the arteries and deep veins are the surfaces of TopBrain’s expert labels of the same scan; what a CT does not show (the cranial nerves, the dural sinuses and arteries TopBrain does not label, the soft tissue and the landmark names) comes from the Z-Anatomy model, scaled and smoothly deformed onto this skull (pipeline/skullbase_ct.py), so those positions are approximate. Nothing is placed by hand.')
        : h('p', {}, 'All geometry and every landmark come from one model: ', h('a', { href: d.url, target: '_blank', rel: 'noopener' }, d.name), '. Nothing is placed by hand. The pipeline (pipeline/skullbase_export.py) reads the model in Blender and records how each point was derived.'),
      ...d.citation.map((c, i) => h('p', { class: 'cite' }, c, ' ', h('a', { href: d.citationUrls[i], target: '_blank', rel: 'noopener' }, 'DOI'))),
      h('p', { class: 'aside' }, d.note)),
    h('section', { class: 'card' },
      h('h2', {}, 'Definitions'),
      h('p', {}, `The definitions on the cards (${Object.keys(DEFINITIONS).length}) are the Wikipedia texts that Z-Anatomy ships with its model, under CC BY-SA 3.0, shortened to their lead section. They have not been checked against the literature yet; peer-reviewed teaching notes will be added on top of them.`),
      h('details', { class: 'more' }, h('summary', {}, `Wikipedia source pages (${urls.length})`),
        h('ul', { class: 'refs' }, ...urls.map((u) => h('li', {}, h('a', { href: u, target: '_blank', rel: 'noopener' }, decodeURIComponent(u.replace(/^https?:\/\/en\.wikipedia\.org\/wiki\//, '')).replace(/_/g, ' '))))))),
    h('section', { class: 'card' },
      h('h2', {}, 'Landmarks'),
      h('p', {}, `${OWN_LMS.filter((l) => !l.how && !l.placed).length} labelled points on the cranial bones, each the point Z-Anatomy anchors to its bone (the label line’s hooked end), with the bone and part from Z-Anatomy’s anatomical hierarchy.`),
      // (the points the trigeminal neuralgia views add are described in that section, below; on v1 the points drawn by rule
      // are the ear's, put on Z-Anatomy's own structures)
      SB_MODEL === 'zanatomy' && OWN_LMS.some((l) => l.placed && l.part !== 'Floor of fourth ventricle') ? h('p', {}, `${OWN_LMS.filter((l) => l.placed && l.part !== 'Floor of fourth ventricle').length} points of the ear (the fundus of the internal acoustic meatus, the geniculate ganglion, the facial nerve’s second genu, the oval window and the bone over the superior semicircular canal, both sides) are drawn by rule on Z-Anatomy’s own structures, which do not label them (each card says how).`)
      : OWN_LMS.some((l) => l.placed && l.part !== 'Floor of fourth ventricle') ? h('p', {}, `${OWN_LMS.filter((l) => l.placed && l.part !== 'Floor of fourth ventricle').length} points on the cranial floor (the clinoid processes, the sella’s parts, the petrous apex and others) are put on this CT’s bone: the clinoids and petrous apex found on the bone itself, the others the Z-Anatomy model’s points, fitted onto this CT and moved to its bone, mirrored for the side the model does not label (pipeline/skullbase_v3_floor.py; each card says how).`) : null,
      LANDMARKS.some((l) => l.part === 'Floor of fourth ventricle') ? h('p', {}, `${LANDMARKS.filter((l) => l.part === 'Floor of fourth ventricle').length} points on the floor of the fourth ventricle (the facial colliculi, the hypoglossal and vagal trigones, the vestibular areas, the median sulcus and the obex) are the Z-Anatomy model’s: Z-Anatomy does not label them, so each is put on its fitted fourth ventricle over the model’s nucleus beneath it (the abducens, hypoglossal and vagal nuclei, the vestibular nuclei), the obex at the floor’s caudal tip, and carried into this CT with the ventricle (pipeline/skullbase_v3_rhomboid.py; each card says how).`) : null,
      SB_MODEL === 'ct' ? null : [
        h('p', {}, `${LANDMARKS.filter((l) => l.how).length} more points (both sides) mark foramina Z-Anatomy does not label: each is located where the nerves or vessels that pass through it cross the bone (pipeline/skullbase_foramina.py; the rule is on its card). What passes through each comes from these open-access sources:`),
        h('ul', { class: 'refs' }, ...FORAMEN_REFS.map((r) => h('li', {}, r.citation, ' ', h('a', { href: r.url, target: '_blank', rel: 'noopener' }, 'DOI')))),
      ]),
    ...tnSources(),
  );
  return { el, render() { /* stateless */ } };
}

export function skullCreditsPage() {
  if (SB_MODEL === 'v3') return temporalCreditsPage();
  const el = h('div', { class: 'page wrap' });
  const d = SB_MANIFEST.dataset;
  el.append(
    h('h1', {}, 'Credits and licences'),
    h('section', { class: 'card', id: 'zanatomy' },
      h('h2', {}, d.name),
      h('p', {}, h('strong', {}, 'Licence: '), d.licence, SB_MODEL === 'ct'
        ? '. These files are not under the GPL like the project’s code: the TopBrain-derived parts may be used non-commercially with the source given (commercial use needs the data owner’s permission); the Z-Anatomy-derived parts stay under CC BY-SA with attribution.'
        : '. These files are not under the GPL like the project’s code: adapted versions must stay under CC BY-SA with attribution.'),
      h('p', {}, 'Attribution, as the authors ask:'),
      h('ul', {}, ...d.attribution.map((a) => h('li', {}, a))),
      h('p', { class: 'aside' }, UPSTREAM_NOTE),
      h('p', { class: 'aside' }, 'Authors of the original model: Kousaku Okubo (BodyParts3D); Gauthier Kervyn (Z-Anatomy design, 3D, anatomy); Marcin Zielinski (Blender add-on); Lluis Vinent (Unity development).'),
      SB_MODEL === 'ct' ? h('p', { class: 'aside' }, 'Detailed model, changes made: the bone surface taken from the TopBrain CT angiogram (case 011) at 400 HU (thin bone down to 170 HU where it adjoins that bone, so partial volume does not open holes in it) within TotalSegmentator’s skull mask, with the walls of the air sinuses added as a thin shell (bone thinner than a voxel next to air, such as the sellar floor, falls below any threshold), the facial bones (cut off by the scan) left out, smoothed, decimated and named bone by bone after the fitted Z-Anatomy model; the TopBrain vessel labels meshed; the CT turned rigidly into the Z-Anatomy model’s frame; the Z-Anatomy nerves, the vessels TopBrain does not label, the soft tissue and the landmarks scaled and smoothly deformed onto this skull. Data source: TopBrain 2025 challenge, University Hospital Zurich (https://zenodo.org/records/16878417).') : '',
      h('p', { class: 'aside' }, 'Changes made: bones, soft tissue, vessels and cranial nerves of the head exported from the Z-Anatomy Blender file; coordinates converted to millimetres from the hypophysial fossa landmark (patient right, anterior, superior); midline structures cut at the midline; bones smoothed by one subdivision level, decimated and shaded with baked ambient occlusion; vessels and nerves rebuilt as tubes around their centre lines with Z-Anatomy’s modelled radius (at least 0.3 mm) and cropped to the head; files converted to compressed glTF; definitions shortened to their lead section.'),
      ...d.citation.map((c, i) => h('p', { class: 'cite' }, c, ' ', h('a', { href: d.citationUrls[i], target: '_blank', rel: 'noopener' }, 'DOI'))),
      h('p', {}, h('a', { href: d.url, target: '_blank', rel: 'noopener' }, 'Z-Anatomy repository'))),
    h('section', { class: 'card' },
      h('h2', {}, 'Software'),
      h('p', {}, 'three.js, zod, Vite and glTF-Transform (MIT), meshoptimizer (MIT); Blender (GPL) to read the model during the build. Font: Atkinson Hyperlegible, SIL Open Font License 1.1, self-hosted. The source code is GPL-3.0.')),
  );
  // every licence named on the page links to its text, and every printed address is a link
  linkLicences(el);
  return { el, render() { /* stateless */ } };
}
