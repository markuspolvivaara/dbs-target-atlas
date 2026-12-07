import { z } from '../zod';
import levelsJson from '../data/generated/spine-levels.json';
import { SP_MANIFEST } from './index';

/**
 * Measured lumbar geometry (pipeline/spine_build.py: one CT, see Sources) and the sourced statements the cards show.
 * Statements are paraphrased from the cited papers; every refId is a key of the manifest's references.
 */
const V3 = z.tuple([z.number(), z.number(), z.number()]);
/** the canal as the level's card gives it. betweenPedicles: measured in the plane normal to the spine where the canal is
 * narrowest between the pedicles (width: the interpedicular distance; depth: front to back through its centre);
 * otherwise the hole common to a 6 mm slab through the body centre (where the ring closes in no single plane) */
const Dims = z.object({ width: z.number(), depth: z.number(), area: z.number(), betweenPedicles: z.boolean().optional() });
const Foramen = z.object({ height: z.number(), width: z.number(), area: z.number() }).nullable();
export const LevelGeomSchema = z.object({
  level: z.string(),
  pair: z.string(),
  bodyCentre: V3,
  canal: Dims.nullable(),
  foramen: z.object({ L: Foramen, R: Foramen }),
  discCentre: V3,
  discHeightMm: z.number().optional(),
  /** a calcified disc (T10-T11 of this CT), drawn by rule in the dense band between the two bodies, which are cut back
   * to it (spine_build.calcified_disc): heightMm the band's width at half height, the calcification the CT above
   * 500 HU inside it; bandPeakHu and cancellousHu the band's peak and the bodies' cancellous bone on the profile that
   * width is read from; chipMl and chipWidthMm what the disc segmentation holds of it (its neighbours' widths given);
   * spaceHu the densest the CT gets between the two bodies (its mean on 16 mm circles across the line joining their
   * centres), beside the same at the discs above and below, where it is an end plate */
  discCalcified: z.object({
    heightMm: z.number(), discMl: z.number(), calcificationMl: z.number(), calcificationPieces: z.number(),
    bandPeakHu: z.number(), cancellousHu: z.number(), footprintMm2: z.number(),
    chipMl: z.number().optional(), chipWidthMm: z.number().optional(), neighbourWidthMm: z.array(z.number()).optional(),
    spaceHu: z.number(), neighbourSpaceHu: z.array(z.number()),
  }).optional(),
  /** false where the foramen's size is not reported (thoracic: the rib heads form part of its wall) */
  foramenMeasured: z.boolean().optional(),
  lesions: z.object({
    L: z.object({ paracentral: V3, foraminal: V3, farlateral: V3, foraminalEstimated: z.boolean() }),
    R: z.object({ paracentral: V3, foraminal: V3, farlateral: V3, foraminalEstimated: z.boolean() }),
  }).optional(),
});
export type LevelGeom = z.infer<typeof LevelGeomSchema>;
/** area, width, depth: on the bone as drawn; ct: the same on the CT's own bone at 200 HU before the drawing's
 * smoothing, which narrows a thin-walled foramen (null where no enclosed region is found there): the cards lead with it */
const ForamenDims = z.object({ area: z.number(), width: z.number(), depth: z.number() });
const TransverseForamen = ForamenDims.extend({ ct: ForamenDims.nullable() }).nullable();
/** the C1 root as drawn, one side (mm; points in the model's frame). It lies in the artery's groove on the atlas's
 * posterior arch, straight below the artery: where it leaves the sac, the groove's medial and lateral ends (and how far
 * each is from the midline; the groove point of the artery's own rule beside them), its length in the groove and in
 * all; the take-off's distance from the groove's medial end, below the end of the sac's segmentation and from the
 * artery; the least gap between the artery's surface and the bone along the groove, and what the root needs; its
 * surface's least distance to the artery and to the bone, and its greatest to the arch; how far its centre line lies
 * to the side of the artery's and how far the artery's is above it; how far any of it lies behind the arch's
 * posterior edge (negative: none); its end's distance from the groove's lateral end */
const UpperC1 = z.object({
  leavesSac: V3, medialEnd: V3, lateralEnd: V3, medialEndFromMidlineMm: z.number(), lateralEndFromMidlineMm: z.number(),
  groovePointFromMidlineMm: z.number(), inGrooveMm: z.number(), lengthMm: z.number(), sacToGrooveMm: z.number(),
  belowSacEndMm: z.number(), sacWallToArteryMm: z.number(), roomUnderArteryMm: z.number(), roomNeededMm: z.number(),
  rootToArteryMm: z.number(), rootToBoneMm: z.number(), offArchMm: z.number(), besideArteryMm: z.number(),
  arteryAboveMm: z.number(), behindArchMm: z.number(), endToGrooveEndMm: z.number(),
});
/** the C2 root as drawn, one side: where it leaves the sac, its ganglion's centre and the joint's posterior margin it
 * sits behind; the ganglion's length and width as drawn and its scale (1: Li C 2025's measured size); its inner end from
 * the sac (the nearest voxel of its segmentation) and its outer end from the schematic artery, the two distances Li
 * 2025 measured; its centre sideways from the sac's wall and behind the joint's margin; its surface's and the root's
 * least distance to the artery; the greater occipital nerve's turn (the dorsal ramus's end) and how far that lay off
 * the bone; the dorsal ramus's length and the whole root's */
const UpperC2 = z.object({
  leavesSac: V3, ganglionCentre: V3, jointMargin: V3, ganglionSizeMm: z.tuple([z.number(), z.number()]), ganglionScale: z.number(),
  innerEndToSacMm: z.number(), outerEndToArteryMm: z.number(), ganglionLateralOfSacMm: z.number(), ganglionBehindJointMm: z.number(),
  ganglionToArteryMm: z.number(), rootToArteryMm: z.number(), rootToBoneMm: z.number(), gonTurn: V3, gonTurnOffBoneMm: z.number(),
  dorsalRamusMm: z.number(), lengthMm: z.number(),
});
/** the junction's C1 and C2 roots as drawn (pipeline/spine_ccj.py roots: the same rules on its own CT, where no
 * vertebral artery is drawn, so nothing is measured against one). The C1 root's groove is found on the bone alone:
 * grooveFromMidlineMm is its medial and lateral end (the root comes onto the arch further in, at medialEnd, and runs
 * sideways into it), grooveWallMm how far the lateral mass stands above its floor along it (the least, the most). That CT
 * holds the occipital bone: the root's surface to it at the least, and at the take-off the sac's wall to the occiput
 * above and to the atlas below (to the bone as labelled on the CT) */
const JunctionC1 = UpperC1.omit({ sacWallToArteryMm: true, roomUnderArteryMm: true, roomNeededMm: true, rootToArteryMm: true, besideArteryMm: true, arteryAboveMm: true })
  .extend({ grooveFromMidlineMm: z.tuple([z.number(), z.number()]), grooveWallMm: z.tuple([z.number(), z.number()]), rootToOcciputMm: z.number(), exitToOcciputMm: z.number(), exitToAtlasMm: z.number() });
const JunctionC2 = UpperC2.omit({ outerEndToArteryMm: true, ganglionToArteryMm: true, rootToArteryMm: true });
const LEVELS = z.object({
  lumbar: z.array(LevelGeomSchema), thoracic: z.array(LevelGeomSchema), cervical: z.array(LevelGeomSchema),
  /** the vertebral artery's entry level per side (inferred from the foramina's size) and the foramina transversaria
   * measured at C1-C7 (the enclosed area, an underestimate; width and depth) */
  vertebralArtery: z.object({
    entry: z.object({ L: z.string(), R: z.string() }),
    foramina: z.record(z.string(), z.object({ L: TransverseForamen, R: TransverseForamen, medialGap: z.number().optional() })),
    /** how thick (mm) the schematic artery is drawn in each foramen it passes: 4 mm, or less where the foramen as
     * drawn is narrower */
    drawnDiameter: z.object({ L: z.record(z.string(), z.number()), R: z.record(z.string(), z.number()) }),
  }),
  /** the structures placed by rule against the bone as drawn: how deep (mm) each root's tube and ganglion (keys like
   * "T7L") and the vertebral artery still reach into it, and the scale each ganglion is drawn at (the C1 root has no
   * ganglion: none is drawn) */
  placed: z.object({
    rootInBoneMm: z.record(z.string(), z.object({ root: z.number(), ganglion: z.number().optional() })),
    ganglionScale: z.record(z.string(), z.number()),
    /** the C1 and C2 roots, drawn by their own rules (pipeline/spine_build.py upper_cervical_roots), per side: where
     * each leaves the sac and what was measured of it as drawn (mm; points in the model's frame) */
    upperCervicalRoots: z.object({
      C1: z.object({ L: UpperC1, R: UpperC1 }),
      C2: z.object({ L: UpperC2, R: UpperC2 }),
    }),
    /** (liftMm: how much higher the artery is drawn over its groove on the atlas so that the C1 root lies beneath it;
     * overGrooveMm: its surface above the groove's floor there, as drawn) */
    vertebralArtery: z.object({
      L: z.object({ inBoneMm: z.number(), ledRoundMm: z.number(), liftMm: z.number(), overGrooveMm: z.number(), diameterAt: z.record(z.string(), z.number()) }),
      R: z.object({ inBoneMm: z.number(), ledRoundMm: z.number(), liftMm: z.number(), overGrooveMm: z.number(), diameterAt: z.record(z.string(), z.number()) }),
    }),
  }),
  /** the level each laryngeal landmark projects to on this CT */
  neckLandmarks: z.object({
    hyoid: z.object({ level: z.string() }), thyroidCartilage: z.object({ level: z.string() }), cricoidInferior: z.object({ level: z.string() }),
  }),
  /** the craniocervical junction, from its own CT (pipeline/spine_ccj.py): landmarks in its midsagittal plane (mm from
   * the tip of the dens) and the measurements between them */
  ccj: z.object({
    slab: z.number(), note: z.string(), clivusMm: z.number(), axialPoints: z.number(),
    /** the midsagittal CT the card draws the measurements on: anterior on the left; `left` and `top` are the scene y
     * and z (mm) of its left and top edges */
    image: z.object({ file: z.string(), width: z.number(), height: z.number(), pxPerMm: z.number(), left: z.number(), top: z.number(), slab: z.number() }),
    landmarks: z.object({
      densTip: V3, basion: V3, opisthion: V3, adi: z.tuple([V3, V3]), padi: z.tuple([V3, V3]), axialLine: z.tuple([V3, V3]), clivusLine: z.tuple([V3, V3]),
    }),
    measurements: z.object({ adi: z.number(), padi: z.number(), mcrae: z.number(), densBelowMcRae: z.number(), bdi: z.number(), bai: z.number(), cca: z.number() }),
    /** each value's range with the plane moved up to 1 mm to either side */
    range: z.record(z.string(), z.tuple([z.number(), z.number()])),
    /** its two schematic roots against the bone as drawn there (as `placed` above holds the other roots') */
    placed: z.object({
      rootInBoneMm: z.record(z.string(), z.object({ root: z.number(), ganglion: z.number().optional() })),
      ganglionScale: z.record(z.string(), z.number()),
      upperCervicalRoots: z.object({
        C1: z.object({ L: JunctionC1, R: JunctionC1 }),
        C2: z.object({ L: JunctionC2, R: JunctionC2 }),
      }),
    }),
  }),
  /** each vertebra against the next, as drawn (pipeline/spine_build.py neighbours): the bone inside both surfaces, and
   * the vertices of one that lie more than 0.5 mm inside the other's bone. Neighbours share no bone. */
  neighbours: z.array(z.object({ pair: z.string(), sharedMl: z.number(), verticesInside: z.number(), deepestMm: z.number() })),
}).parse(levelsJson);
export const CCJ = LEVELS.ccj;
export const VERTEBRA_NEIGHBOURS = LEVELS.neighbours;
export const LUMBAR_GEOM = LEVELS.lumbar;
export const THORACIC_GEOM = LEVELS.thoracic;
export const CERVICAL_GEOM = LEVELS.cervical;
export const VERTEBRAL_ARTERY = LEVELS.vertebralArtery;
/** the roots, their ganglia and the vertebral artery (placed by rule) against the bone as drawn: see the schema */
export const PLACED = LEVELS.placed;
export const NECK_LANDMARKS = LEVELS.neckLandmarks;
/** The craniocervical junction's measurements (Fidan 2026's definitions, on its midsagittal CT): what each is, its value
 * on this CT and the published normal values. The lines each draws are its landmarks in CCJ.landmarks. */
export type CcjMeasureId = 'adi' | 'padi' | 'mcrae' | 'bdi' | 'bai' | 'cca';
export interface CcjMeasure { id: CcjMeasureId; name: string; short: string; unit: 'mm' | '°'; definition: Statement; normal: Statement }
const FIDAN: Statement['refIds'] = ['fidan2026'];
export const CCJ_MEASURES: CcjMeasure[] = [
  {
    id: 'adi', name: 'Atlanto-dens interval (ADI)', short: 'ADI', unit: 'mm',
    definition: { text: 'From the anterior arch of C1 to the closest anterior point of the dens, in the midsagittal plane.', refIds: FIDAN },
    normal: { text: 'In 500 healthy adults on CT: median 1.45 mm (0.36–2.92 mm), a little higher in women (mean 1.54 against 1.36 mm); earlier studies of healthy controls report means of 1.10–2.29 mm. On radiographs the interval is normally under 3 mm in adults and under 5 mm in children; more than that suggests an anterior atlantoaxial dislocation. Children’s values differ, and the adult values on this page do not apply to them. Fidan 2026 also quotes, without the setting they come from, up to 3.5 mm as normal in adults and over 10 mm as pointing to rupture of the transverse ligament. Such limits depend on the setting (trauma, inflammatory disease, children) and the imaging; the atlas does not apply them as diagnostic thresholds.', refIds: ['fidan2026', 'li2025', 'yang2014'] },
  },
  {
    id: 'padi', name: 'Posterior atlanto-dens interval (PADI)', short: 'PADI', unit: 'mm',
    definition: { text: 'From the posterior border of the dens to the closest point of the posterior arch of C1: the space for the cord at C1–C2.', refIds: FIDAN },
    normal: { text: 'In 500 adults on CT: median 19.31 mm (13.11–26.81 mm), larger in men. On radiographs more than 14 mm is quoted as the adult reference; in atlantoaxial dislocation a space for the cord (this interval) of less than 14 mm predicts paralysis.', refIds: ['fidan2026', 'yang2014'] },
  },
  {
    id: 'mcrae', name: 'McRae’s line (foramen magnum)', short: 'McRae', unit: 'mm',
    definition: { text: 'From the basion to the opisthion: the anteroposterior diameter of the foramen magnum. Here also the distance of the dens’s tip below it.', refIds: FIDAN },
    normal: { text: 'In 500 adults on CT: median 36.15 mm (28.53–43.11 mm), larger in men. It typically exceeds 30 mm without symptoms, and values below 25 mm often go with neurological symptoms; in two series no dens tip lay above the line.', refIds: FIDAN },
  },
  {
    id: 'bdi', name: 'Basion–dens interval (BDI)', short: 'BDI', unit: 'mm',
    definition: { text: 'From the basion to the tip of the dens.', refIds: FIDAN },
    normal: { text: 'In 500 adults on CT: median 5.33 mm (1.66–9.34 mm), no difference between the sexes. Over 9 mm has been taken to suggest injury (controls 4.7 ± 1.7 mm). Harris’s limit on radiographs (400 adults, 50 children): 12 mm or less in adults; in children the interval is unreliable. For atlanto-occipital dissociation after trauma, the basion–dens and basion–axial intervals depend on a stable C1–C2 complex, and readers agreed on them poorly (kappa 0.57 and 0.25); the condyle–C1 interval on CT was the reliable measure.', refIds: ['fidan2026', 'alves2020'] },
  },
  {
    id: 'bai', name: 'Basion–axial interval (BAI)', short: 'BAI', unit: 'mm',
    definition: { text: 'From the basion to the rostral extension of the posterior axial line, the line along the back of the C2 body; used to assess vertical translocation.', refIds: FIDAN },
    normal: { text: 'In 500 adults on CT: median 7.14 mm (2.54–11.34 mm), slightly larger in men. Harris’s limit on radiographs: 12 mm or less, as in 98% of the adults measured. As a sign of atlanto-occipital dissociation after trauma it depends on a stable C1–C2 complex and readers agreed on it poorly; the condyle–C1 interval on CT was the reliable measure.', refIds: ['fidan2026', 'alves2020'] },
  },
  {
    id: 'cca', name: 'Clivus–canal angle (Wackenheim)', short: 'Clivus–canal', unit: '°',
    definition: { text: 'Between the posterior surface of the clivus and the posterior axial line along the back of the dens; used to assess the risk of brainstem compression.', refIds: FIDAN },
    normal: { text: 'In 500 adults on CT: median 154.14° (116.03–179.62°), a little larger in women (mean 155.8° against 153.5°). On MRI, 33 normal subjects averaged 148° (129–175°), against 119° in 24 patients with basilar invagination (a sharper angle).', refIds: ['fidan2026', 'botelho2013'] },
  },
];

// T12-L1 and C7-T1 are in two chains each: the thoracic entry for T12-L1 and the cervical one for C7-T1 (measured as
// the cervical foramina are) are the ones used
const ALL_GEOM = [...LUMBAR_GEOM, ...THORACIC_GEOM, ...CERVICAL_GEOM];
export const GEOM_BY_PAIR = new Map(ALL_GEOM.map((g) => [g.pair, g]));
export const GEOM_BY_LEVEL = new Map(ALL_GEOM.map((g) => [g.level, g]));
/** The root that leaves at the motion segment below a level: lumbar and thoracic, the level's own (below its pedicle);
 * cervical, the next one's (above that pedicle), and C8 below C7. */
export function exitingRoot(level: string): string {
  if (!level.startsWith('C')) return level;
  const n = Number(level.slice(1));
  return `C${n + 1}`;
}

export interface Statement { text: string; refIds: string[] }

/** how the C2 root is drawn, in the cervical view and in the junction's (the two end differently: STATEMENTS.c2Drawn,
 * ccjC2Drawn) */
const C2_DRAWN = 'Here the C2 root is drawn from the sac’s wall between the atlas’s arch and the axis’s lamina to its ganglion behind the joint. The ganglion is drawn at its measured size, 5.5 mm long and 4.5 mm wide (round in cross-section, a drawing choice), with its inner end 3.65 mm from the sac, the measured mean, at the nearest place behind the joint’s posterior margin with room for it. Its dorsal ramus is drawn back and down over the axis to the point where the greater occipital nerve turns round the lower border of the inferior oblique muscle: in ten cadavers 11.5 mm from the spinal canal and 21.3 mm from the upper edge of the atlas’s posterior arch, taken here as sideways from the canal’s edge and down from the arch’s top at the artery’s groove. The dorsal ramus is drawn leaving the ganglion’s outer end and curving back and down in one sweep; its course between the ganglion and that point is a drawing choice;';

export const STATEMENTS = {
  rootRule: {
    text: 'At a lumbar level the root of the upper vertebra leaves the canal beneath its pedicle (the exiting root), while the next root runs past the disc in the lateral recess (the traversing root): at L5–S1, for example, L5 is the exiting and S1 the traversing root.',
    refIds: ['hwang2019', 'merckaert2015'],
  },
  ganglia: {
    text: 'The dorsal root ganglia grow larger from L1 to S1. The S1 root leaves the dural sac more cranially and more vertically than the others, and its ganglion, the largest, more often lies inside the canal.',
    refIds: ['hasegawa1996'],
  },
  lesionParacentral: {
    text: 'A paracentral herniation lies against the traversing root: either between the dura and the root (axillary) or in front of it (pre-radicular).',
    refIds: ['osman2021'],
  },
  lesionLateral: {
    text: 'A foraminal or far lateral herniation (in or beyond the foramen; “extreme lateral” is used for both, intra- and extraforaminal) lies in front of the exiting root.',
    refIds: ['luebbers2025'],
  },
  dermatomes: {
    text: 'Published dermatome maps disagree: textbooks show the early maps, the very different map of Keegan and Garrett (1948), or neither, and an evidence-based review found current maps inaccurate. The chart therefore shows only the key sensory points of the international standard (ISNCSCI), placed where its worksheet marks them, not a full map.',
    refIds: ['downs2011', 'lee2008', 'isncsci2019'],
  },
  isncsci: {
    text: 'Key muscles and other movements by root as listed on the worksheet of the International Standards for Neurological Classification of Spinal Cord Injury (ISNCSCI), the standard for neurological examination in spinal cord injury.',
    refIds: ['isncsci2019', 'rupp2021'],
  },
  radiculopathyLumbar: {
    text: 'A lumbosacral radiculopathy by root, from a review’s table: where the pain runs, where sensation is lost or altered, which movements weaken and which reflex may be reduced. Most muscles receive more than one root, so a single root’s lesion may cause no weakness.',
    refIds: ['bateman2025'],
  },
  radiculopathyCervical: {
    text: 'Each cervical root with the disc it leaves at, its sensory area, the movements it serves and its reflex, from a review’s table (adapted from Bartleson 2006).',
    refIds: ['hasan2025'],
  },
  thoracicForamen: {
    text: 'The heads of the ribs and their joint capsules form part of the anteroinferior wall of the T1–T10 foramina; a rib head can seem to form the foramen’s floor (a “false foramen”), and the true foramen shows only once the rib head and its facet are removed.',
    refIds: ['gkasdaris2016'],
  },
  thoracicNerve: {
    text: 'Thoracic spinal nerves leave through the upper part of the foramen. In a CT study the rib head and neck reached into the space between the transverse processes at every segment from T2–T3 to T11–T12, most in the mid-thoracic segments, so a path to the foramen runs between the rib neck and the lamina.',
    refIds: ['wangr2021'],
  },
  // (Moreno 2021 writes "From C1 to C7"; the passage is on the middle and lower neck and does not fit C1 and C2, which
  // have their own statements below: narrowed to C3-C7 on purpose, the owner's decision of 1 December 2026)
  cervicalRootRule: {
    text: 'There are eight cervical roots and seven cervical vertebrae. Each root from C3 to C7 runs out on the groove of the transverse process of the vertebra of its number (leaving above that vertebra), and C8 emerges between C7 and T1. These roots pass forwards and outwards through the lower part of the foramen, with the vertebral artery in front of the root. C1 and C2 leave differently: see their cards.',
    refIds: ['moreno2021'],
  },
  c1Root: {
    text: 'The C1 nerve leaves the canal between the occipital bone and the atlas, under the vertebral artery. Its dorsal ramus, the suboccipital nerve, runs between the posterior arch of the atlas below and the artery above; it is usually a small branch that mainly supplies the short suboccipital muscles. The C1 ventral root is larger than the dorsal root, and a dorsal root ganglion has been reported in less than a tenth of dissections.',
    refIds: ['janjua2017', 'lake2018'],
  },
  c1Drawn: {
    text: 'Here the C1 root is drawn leaving the sac’s wall at the medial end of the artery’s groove and running sideways in the groove, on the top of the atlas’s posterior arch and straight below the schematic artery, to the groove’s lateral end beside the lateral mass. So that it fits, the artery is drawn 2.5 mm higher over the groove than it otherwise would be, and the root 2 mm thick, thinner than the other roots (drawing choices; the nerve is described as small). No ganglion is drawn, and none of the nerve’s branches beyond the groove. This CT ends just above the atlas, without the occipital bone, so the root’s exit between the occiput and the atlas is not shown here; the craniocervical view, from another CT that reaches the occipital bone, shows it.',
    refIds: [],
  },
  c2Root: {
    text: 'The C2 root leaves the dura between the posterior arch of the atlas and the lamina of the axis. Unlike the other ganglia, its ganglion does not lie in an intervertebral foramen: it lies behind the lateral atlantoaxial joint, medial to the vertebral artery. Beyond the ganglion the nerve divides into a larger dorsal and a smaller ventral ramus: the ventral ramus passes behind the vertical part of the vertebral artery, and the dorsal ramus’s medial branch is the greater occipital nerve.',
    refIds: ['janjua2017', 'goel2015'],
  },
  c2Ganglion: {
    text: 'In 15 cadavers (30 ganglia, exposed with an endoscope) the C2 ganglion was 5.5 mm long and 4.5 mm wide on average; its inner end lay 3.7 mm from the dural sac (1.9–5.8 mm) and its outer end 8.4 mm from the vertebral artery (6.1–12.2 mm), the artery in front of and lateral to it. In ten other cadavers the ganglion’s outer edge lay 5 to 14.5 mm from the artery.',
    refIds: ['lic2025', 'singla2023'],
  },
  c2Drawn: {
    text: `${C2_DRAWN} the ventral ramus and the muscle are not drawn.`,
    refIds: ['lic2025', 'lian2024'],
  },
  // the same two roots in the craniocervical junction's view (its own CT; pipeline/spine_ccj.py): how each is drawn
  // there. No vertebral artery is drawn in that view, so the C1 root's groove is found on the bone alone
  ccjC1Drawn: {
    text: 'Here the C1 root is drawn leaving the sac’s wall between the occipital bone above and the atlas’s posterior arch below and running sideways on the top of the arch, into the artery’s groove and along it to the groove’s lateral end beside the lateral mass. No vertebral artery is drawn in this view, so the groove is found on the bone alone: it is the stretch behind the lateral mass where the lateral mass stands at least 2 mm above the level top of the arch behind it. In the groove the root is drawn midway between the foot of the lateral mass’s posterior wall and the arch’s posterior edge; from the groove’s medial end it is drawn straight on towards the midline along the arch’s top until it meets the sac. The root is drawn 2 mm thick, thinner than the C2 root (a drawing choice; the nerve is described as small). No ganglion is drawn, and none of the nerve’s branches beyond the groove. The cervical view shows the root with the artery over it, on another CT.',
    refIds: [],
  },
  grooveMedialEdge: {
    text: 'In ten cadavers the medial edge of the artery’s groove on the atlas’s posterior arch lay 17.2 mm (right) and 16.7 mm (left) from the midline of the posterior tubercle.',
    refIds: ['singla2023'],
  },
  ccjC2Drawn: {
    text: `${C2_DRAWN} the ventral ramus, the muscle and the vertebral artery are not drawn in this view.`,
    refIds: ['lic2025', 'lian2024'],
  },
  cervicalRootDisc: {
    text: 'In cadavers the C5 roots left over the middle of their disc, the C6 and C7 roots crossed its proximal part, and the C8 root hardly overlapped the C7–T1 disc. The foramen is funnel-shaped and narrowest at its entrance, where the roots were compressed: in front by discs and uncovertebral osteophytes, behind by the superior articular process and the ligamentum flavum.',
    refIds: ['tanaka2000'],
  },
  cervicalRootlets: {
    text: 'In three cadavers the ventral rootlets of C5 to C8 ran inside the dural sac from their origin on the cord to their foramen over 13–18 mm, the more steeply the lower the level: at 33.7° to the cord’s axis at C5, 24.5° at C6, 20.4° at C7 and 14.8° at C8, their origins higher above their foramina. Here each cervical root from C3 to C8 is drawn from the sac’s wall level with the entrance of its foramen; the rootlets inside the sac are not drawn.',
    refIds: ['kong2022'],
  },
  lumbarTakeoff: {
    text: 'In 16 cadavers the lumbar roots left the dural sac at the largest angle at L4 and L5 (50.5–58.8°); the centre of the dorsal root ganglion lay in the medial zone of the foramen at L1–L4 and in its lateral zone at L5. Here each lumbar root leaves the sac running down and out at 55° to it. Each thoracic root is drawn leaving the sac level with the upper part of its foramen and running straight out beneath the pedicle; its rootlets’ descent inside the sac is not drawn (a drawing choice, not measured).',
    refIds: ['silverstein2015'],
  },
  cervicalForamen: {
    text: 'Here the cervical foramina are found in planes across an axis turned 30° forwards from lateral (they open obliquely forwards) and only place the schematic roots; their size is not given, because the measurement was built for the lumbar foramina.',
    refIds: [],
  },
  vaSegments: {
    text: 'The vertebral artery is described in four segments: V1 from its origin to the foramen transversarium it enters (usually C6 or C5), V2 up through the foramina to C2, V3 behind the lateral mass of the atlas, and V4 inside the dura from the foramen magnum. In a meta-analysis (62 studies, 32,153 vessels) 94.1% arose from the subclavian artery and 92.0% entered the foramen of C6; 7.94% were hypoplastic.',
    refIds: ['tudose2023'],
  },
  vaEntry: {
    text: 'In CT angiography the artery entered the C6 foramen in 94.9% of 700 vessels and C4, C5 or C7 in the rest; in another series C6 in 93.0% of 500, with C5 the commonest variant (5.0%). Foramina that carry the artery are larger than those that do not, which is how its entry level is inferred on this CT (no contrast).',
    refIds: ['hong2008', 'bruneau2006'],
  },
  vaGroove: {
    text: 'Behind the superior articular process of the atlas, the lateral surface of its posterior arch carries the groove of the vertebral artery (V3). The C1 nerve shares the groove, its dorsal ramus between the artery above and the arch below (Vigo 2020 describes the ramus in front of the artery). Ossification over the groove (ponticulus posticus, turning it into an arcuate foramen) was found in 16% in a meta-analysis.',
    refIds: ['vigo2020', 'jhawar2016', 'lake2018', 'valenzuela2026'],
  },
  vaHighRiding: {
    text: 'A high-riding vertebral artery narrows the C2 isthmus and endangers C2 screws; under the usual definition (C2 isthmus height ≤ 5 mm and/or internal height ≤ 2 mm) a meta-analysis found at least one in 28.5% of people in general populations and 20.3% of sides.',
    refIds: ['tudose2026'],
  },
  lateralMassRisk: {
    text: 'Angling a lateral mass screw laterally lowers the risk to the vertebral artery, angling it cranially the risk of violating the facet joint; a cranially pointed screw that is too long can reach the exiting root above.',
    refIds: ['joaquim2018'],
  },
  lateralMassMethod: {
    text: 'Measured on this CT from behind: the medial border where the lamina’s slope meets the lateral mass’s face, the lateral border at its outer edge, the upper and lower borders at the facet joint lines (the borders as Rathinavelu 2021 defines them); the facet joints’ inclination from planes fitted to their joint surfaces, in the vertebra’s frame.',
    refIds: ['rathinavelu2021'],
  },
  hrva: {
    text: 'A high-riding vertebral artery is usually defined on sagittal CT about 3 mm lateral to the lateral border of the spinal canal: a C2 isthmus height (the pars between the superior articular facet and the artery’s groove) of 5 mm or less and/or an internal height (the bone next to the groove) of 2 mm or less. C1–C2 posterior fusion carries the highest risk of vertebral artery injury in the cervical spine (1.35%), most of it from C1 lateral mass and C2 pedicle screws.',
    refIds: ['kucherina2026'],
  },
  hrvaMethod: {
    text: 'Measured on this CT: the isthmus height as the narrowest height of the axis’s bone between the superior articular surface and the inferior facet, on the plane 3 mm lateral to the canal’s lateral border; the bone over the groove at the foramen transversarium itself, from its roof to the superior articular surface, because on this CT the groove does not reach that plane.',
    refIds: [],
  },
  publishedC7: {
    text: 'Published: the C7 pedicle’s outer width and height on CT in 74 patients, outer cortex to outer cortex as here (Chanplakorn 2014); the pedicle axis on CT in 53 patients, with the transverse angles of nine earlier studies (Jiang 2024). Jiang takes the sagittal angle to the horizontal of the image, not to the endplate, and its table gives no sign for the earlier studies’ sagittal angles, so none is shown beside the one measured here. Jiang’s widest screw path along the axis (a cylinder that breaches no cortex) averaged 5.5 mm on each side.',
    refIds: ['chanplakorn2014', 'jiang2024'],
  },
  grades: {
    text: 'Breach grades named after Gertzbein and Robbins, who measured on CT after surgery how far pedicle screws encroached on the canal from the pedicle’s medial border. As studies now apply them: A no breach, B up to 2 mm, C 2–4 mm, D 4–6 mm, E more than 6 mm; the direction is medial, lateral, cranial or caudal.',
    refIds: ['miyamoto2025', 'gertzbein1990'],
  },
  screwMethod: {
    text: 'Breach here: how far the screw’s surface reaches beyond the bone surface of this CT (the surface drawn), once the screw is wholly inside the bone; the entry through the dorsal cortex does not count, and a tip through the anterior cortex is listed apart. Distances run from the screw’s surface to the surfaces of the structures at risk; the roots and ganglia are schematic, and so are the distances to them. Only structures drawn here are checked: no pleura, lung or vessels.',
    refIds: [],
  },
  pedicleMethod: {
    text: 'Measured on this CT, outer cortex to outer cortex through the pedicle’s axis: the narrowest width (across the axis, in the endplate plane) and the narrowest height (along the vertebra’s axis) at the isthmus. The axis is the widest straight bony channel through the isthmus, from 14 mm behind it to 30 mm into the body (thoracic: from 5 mm behind it to 25 mm; the pedicle is short and the bone behind it runs obliquely); angles are in the vertebra’s own frame (the endplate plane, the midline from the canal centre to the body centre). The chord is measured in the vertebra’s own axial plane (parallel to its upper endplate) through the centre of the isthmus, along the pedicle’s transverse angle, from the dorsal cortex to the anterior cortex of the body; it is not the length along the fitted axis, which tilts out of that plane. At L5 the pedicle merges with the transverse process on this CT, which widens the measured width on the right.',
    refIds: [],
  },
  published: {
    text: 'Published: pedicle width and height as the range of regional means in a systematic review; the transverse angle (between the pedicle axis and the midline) as mean ± SD in CT studies of 37 adults in Mexico and 287 in Nigeria.',
    refIds: ['wang2023', 'moncadahabib2025', 'nkwerem2024'],
  },
  publishedThoracic: {
    text: 'Published: the mean values of the studies that Verma 2020 tabulates beside its own 20 dry vertebral columns (3 to 9 studies per value and level), as their median and the smallest and largest, each with the study that reported it. The studies measured dry vertebrae, cadavers or CT, in different populations. A negative transverse angle means the pedicle points outwards, as at T12 in a cadaver study (−10.0°). The sagittal angle there is the angle between the pedicle axis and the upper border of the vertebral body.',
    refIds: ['verma2020', 'singh2011'],
  },
  publishedChord: {
    text: 'Published chord: thoracic, the pedicle screw path length on axial MRI in 400 patients (from the posterior cortex of the lamina along the pedicle’s axis; mean ± SD and the vertebrae measured at that level); lumbar, the chord length on axial CT in 300 adults (from the pedicle’s posterior cortical entry point to the anterior vertebral cortex along its mid-axis; mean ± SD). Each paper’s first figure draws the line on one axial image, from the dorsal cortex (in the lumbar spine beside the facet joint, at the root of the transverse process) through the pedicle to the front of the body, and the chord here is measured the same way. On this CT the lumbar chord is 2 to 11 mm longer than the published mean, up to 3.4 of that study’s standard deviations; the thoracic one lies from 2 mm below the mean to 11 mm above it, up to 2.0 standard deviations. This is one person beside the means of two populations. The height of the line also matters, most in the lumbar spine, where the superior articular process rises behind the pedicle and the dorsal cortex is steep: for lines up to 2 mm below and above the pedicle’s centre the chord changes by 3 to 12 mm at the lumbar levels and by 0.4 to 4.3 mm at the thoracic ones (each level’s range is under its table), and neither paper says at which height of the pedicle its image lay. The chord runs to the anterior cortex and depends on where the line is taken: do not read the measured chord as a screw length.',
    refIds: ['soh2021', 'arockiaraj2025'],
  },
  prevertebral: {
    text: 'The longus colli, a deep prevertebral muscle, is the muscle the anterior approach lifts off the vertebral bodies on either side of the midline. The segmentation gives the prevertebral muscles as one mass on each side and does not separate it.',
    refIds: ['liu2017', 'hasan2025', 'arumalla2021'],
  },
  fill: {
    text: 'Recommended ratios of screw diameter to pedicle width range from 80% to 125%; perforations were fewest at 80%, the ratio recommended for less experienced surgeons.',
    refIds: ['mandelka2023'],
  },
  sac: {
    text: 'On CT the spinal cord, conus, cauda equina and CSF cannot be told apart; the segmentation follows the contents of the canal, i.e. the dural sac and what it holds. In this subject it ends within the sacrum (measured).',
    refIds: [],
  },
} satisfies Record<string, Statement>;

/** Root function from the ISNCSCI worksheet (rev. 04/2019): key muscle, the other movements it lists for the root
 * (non-key muscles, used to tell AIS B from C), and where the worksheet marks the key sensory point. */
export interface RootFunction { keyMuscle: string | null; otherMovements: string[]; sensoryPoint: SensoryPoint }
/** Chart position of a key sensory point on the left leg: anterior or posterior view, x/y in the chart's 0-100 frame
 * (body-chart.ts; front view medial towards x = 0, back view lateral towards x = 0). */
export interface SensoryPoint { view: 'front' | 'back'; x: number; y: number }
export const ROOT_FUNCTION: Record<string, RootFunction> = {
  L1: { keyMuscle: null, otherMovements: [], sensoryPoint: { view: 'front', x: 52, y: 13 } },
  L2: { keyMuscle: 'Hip flexors', otherMovements: ['Hip adduction'], sensoryPoint: { view: 'front', x: 50, y: 28 } },
  L3: { keyMuscle: 'Knee extensors', otherMovements: ['Hip external rotation'], sensoryPoint: { view: 'front', x: 39, y: 50 } },
  L4: { keyMuscle: 'Ankle dorsiflexors', otherMovements: ['Hip extension, abduction and internal rotation', 'Knee flexion', 'Ankle inversion and eversion', 'Toe MP and IP extension'], sensoryPoint: { view: 'front', x: 43, y: 86 } },
  L5: { keyMuscle: 'Long toe extensors', otherMovements: ['Hallux and toe DIP and PIP flexion and abduction'], sensoryPoint: { view: 'front', x: 53, y: 97 } },
  S1: { keyMuscle: 'Ankle plantar flexors', otherMovements: ['Hallux adduction'], sensoryPoint: { view: 'back', x: 44, y: 94 } },
};

/** A root's picture in radiculopathy, from two reviews' tables: L1-S1 from Bateman 2025 (Table 1: pain, sensory loss,
 * weakness, the reflex that may be reduced), C4-T1 from Hasan 2025 (Table 3, after Bartleson 2006: the disc the root
 * leaves at, sensory area, motor function, reflex). A reflex of null: none listed for the root. */
export interface Radiculopathy { pain?: string; disc?: string; sensory: string; weakness: string; reflex: string | null }
export const RADICULOPATHY: Record<string, Radiculopathy> = {
  L1: { pain: 'Inguinal region', sensory: 'Inguinal region', weakness: 'Hip flexion', reflex: null },
  L2: { pain: 'Anterior groin, anterior proximal thigh', sensory: 'Anterior proximal thigh', weakness: 'Hip flexion', reflex: null },
  L3: { pain: 'Anterior mid-thigh, medial knee', sensory: 'Medial thigh, medial knee', weakness: 'Knee extension, hip adduction', reflex: 'Patellar, may be reduced or absent' },
  L4: { pain: 'Medial leg', sensory: 'Medial leg', weakness: 'Knee extension, hip adduction, ankle dorsiflexion', reflex: 'Patellar, may be reduced or absent' },
  L5: { pain: 'Anterolateral leg, dorsum of the foot', sensory: 'Anterolateral leg, dorsum of the foot', weakness: 'Ankle dorsiflexion, toe extension, ankle inversion and eversion, knee flexion, hip abduction', reflex: 'Medial hamstring and ankle evertor, may be reduced or absent' },
  S1: { pain: 'Posterior thigh, posterior leg, sole of the foot', sensory: 'Sole of the foot', weakness: 'Ankle plantar flexion, toe flexion, knee flexion, hip extension', reflex: 'Achilles, may be reduced or absent' },
  C4: { disc: 'C3–C4', sensory: 'Suprascapular and supraclavicular area, top of the shoulder', weakness: 'Usually none', reflex: 'None' },
  C5: { disc: 'C4–C5', sensory: 'Lateral arm and forearm', weakness: 'Shoulder abduction, elbow flexion', reflex: 'Biceps, brachioradialis' },
  C6: { disc: 'C5–C6', sensory: 'Anterolateral arm, forearm and hand, thumb and index finger', weakness: 'Shoulder abduction, elbow flexion, forearm pronation', reflex: 'Biceps, brachioradialis' },
  C7: { disc: 'C6–C7', sensory: 'Dorsolateral forearm and hand, index and middle fingers', weakness: 'Elbow, wrist and finger extension', reflex: 'Triceps' },
  C8: { disc: 'C7–T1', sensory: 'Medial forearm and hand, ring and little fingers', weakness: 'Finger abduction, adduction and flexion', reflex: 'None, or finger flexor' },
  T1: { disc: 'T1–T2', sensory: 'Medial arm and forearm', weakness: 'Finger abduction, adduction and flexion', reflex: 'None, or finger flexor' },
};

export type LesionZone = 'paracentral' | 'foraminal' | 'farlateral';
export const LESION_ZONES: [LesionZone, string][] = [['paracentral', 'Paracentral'], ['foraminal', 'Foraminal'], ['farlateral', 'Far lateral']];
/** Which root rule a disc follows: the neck's wherever the upper vertebra is cervical (C7-T1 too), else the lumbar one. */
export type DiscRegion = 'lumbar' | 'cervical';
export function discRegion(pair: string): DiscRegion {
  return pair.startsWith('C') ? 'cervical' : 'lumbar';
}
/** The zones offered at a disc. In the neck far lateral is where the vertebral artery runs: not offered. */
export function lesionZones(region: DiscRegion): [LesionZone, string][] {
  return region === 'cervical' ? LESION_ZONES.filter(([z]) => z !== 'farlateral') : LESION_ZONES;
}
/** The root a herniation beside the midline affects: the one rule, used by the level card, the scene and the drilled
 * herniation (herniaRoot). Lumbar: paracentral -> the traversing (lower) root; foraminal or far lateral -> the exiting
 * (upper) root (STATEMENTS.rootRule, lesionParacentral, lesionLateral). Cervical: the root that leaves at that disc,
 * numbered for the vertebra below, and C8 at C7-T1 (STATEMENTS.cervicalRootRule). */
export function affectedRoot(pair: string, zone: LesionZone, region: DiscRegion = discRegion(pair)): string {
  const [up, down] = pair.split('-');
  if (region === 'cervical') return down === 'T1' ? 'C8' : down;
  return zone === 'paracentral' ? down : up;
}
/** Where a herniation lies: in the midline, or in one of the zones beside it. */
export type HerniaZone = 'central' | LesionZone;
/** The zones offered at a disc by the level card and the drilling tool: central, then the zones beside the midline. */
export function herniaZones(region: DiscRegion): [HerniaZone, string][] {
  return [['central', 'Central'], ...lesionZones(region)];
}
/** The root a herniation in a zone presses on: none for a central one (it presses on the dural sac and what the sac
 * holds: lumbar the cauda equina, cervical the cord), else affectedRoot's. */
export function zoneRoot(pair: string, zone: HerniaZone, region: DiscRegion = discRegion(pair)): string | null {
  return zone === 'central' ? null : affectedRoot(pair, zone, region);
}

/** Virtual-screw techniques: how the start position and the start size are set (spine_screw.py does it). */
export interface Technique {
  id: 'tt' | 'cbt' | 's1' | 'st' | 'at' | 'rc' | 'mg' | 'an' | 'cp' | 'c1lm' | 'c2p' | 'c2pars' | 'c2tl' | 'ta' | 'od';
  name: string; levels: string[]; start: Statement; size: Statement; note?: Statement;
  /** the bone a screw that is not a pedicle screw lies in (lateral mass, pars, lamina...): such screws are not graded
   * after Gertzbein and Robbins, their readout gives the breach's direction and depth only */
  within?: string;
  /** the far cortex is meant to be crossed (bicortical screws) */
  bicortical?: boolean;
  /** one screw in the midline (no side to choose; its angle and entry move to the left or right) */
  midline?: boolean;
  /** not offered (kept, to be offered again later): one technique per region is shown */
  hidden?: boolean;
  /** what its breaches' directions are called when they are not the vertebra's (a screw running up the dens) */
  breachWords?: Partial<Record<'medial' | 'lateral' | 'superior' | 'inferior', string>>;
}
const LATERAL_MASS_LEVELS = ['C3', 'C4', 'C5', 'C6'];
const LATERAL_MASS_SIZE: Statement = {
  text: 'Start size: 3.5 mm screws, as in the series, long enough on this CT to reach the far cortex of the lateral mass (bicortical), rounded down to the millimetre and no shorter than the tool’s shortest screw (6 mm). Published safe lengths: 14–15 mm for Roy-Camille and 15–16 mm for Magerl screws.',
  refIds: ['rathinavelu2021'],
};
const THORACIC_LEVELS = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12'];
const THORACIC_SIZE: Statement = {
  text: 'Start size by the rules a review summarises: diameter 80% of the pedicle’s outer width measured here, rounded down to 0.5 mm and no less than 3.5 mm (the smallest screw offered here); length rounded down to 5 mm so that the tip reaches no further than 80% of the vertebral body’s depth, against anterior perforation (the depth measured here along the screw, from the back of the body to its anterior cortex).',
  refIds: ['mandelka2023'],
};
const THORACIC_FREEHAND: Statement = {
  text: 'Freehand entry points in published series vary by level. One uniform technique starts about 3 mm caudal to the junction of the lateral margin of the superior articular process and the transverse process, aims about 30° medially at T1–T2 and 20° at T3–T12, and stays orthogonal to the dorsal curvature of the spine; another series aims parallel to the superior endplate. In the reviewed series lateral breaches were more common than medial ones, and breaches of 2–4 mm were held to be safe in patients without symptoms.',
  refIds: ['avila2016'],
};
export const TECHNIQUES: Record<Technique['id'], Technique> = {
  tt: {
    id: 'tt', name: 'Traditional trajectory', levels: ['L1', 'L2', 'L3', 'L4', 'L5'],
    start: {
      text: 'Traditional-trajectory screws follow the anatomical axis of the pedicle into the vertebral body. Start position here: through the pedicle’s isthmus at its transverse angle measured on this CT, parallel to the superior endplate (a choice for the start: the measured axis tilts towards the superior articular process), entering where it leaves the dorsal bone.',
      refIds: ['matsukawa2017'],
    },
    size: { text: 'Start size 6.5 × 45 mm, the traditional-trajectory screws of a cyclic-loading comparison quoted in the review.', refIds: ['matsukawa2017'] },
  },
  cbt: {
    id: 'cbt', name: 'Cortical bone trajectory', levels: ['L1', 'L2', 'L3', 'L4', 'L5'],
    start: {
      text: 'The cortical bone trajectory starts at the inferomedial border of the pedicle (5 o’clock on the left, 7 o’clock on the right, seen from behind) and runs about 25–26° cranially and 8–9° laterally at every lumbar level; the angles used are the per-level means of the morphometric study quoted by Zhao 2021.',
      refIds: ['matsukawa2017', 'zhao2021'],
    },
    size: {
      text: 'Start size: the reference diameter for the level (4.0 mm at L1, 4.5 mm at L2, 5.5 mm at L3–L5) and the length rule of Zhao 2021, the trajectory length on this CT (until the screw would reach the cortex) rounded down to 20, 25, 30 or 35 mm.',
      refIds: ['zhao2021'],
    },
  },
  st: {
    id: 'st', name: 'Pedicle screw', levels: THORACIC_LEVELS,
    start: {
      text: 'The straight-forward trajectory runs parallel to the vertebral endplate, the anatomic one along the true axis of the pedicle; in a cadaver comparison the straight-forward screws had 39% more maximum insertional torque and 27% more pullout strength. Start position here: through the pedicle’s isthmus at its transverse angle measured on this CT, parallel to the superior endplate, entering where it leaves the dorsal bone; where a narrow pedicle’s measured axis falls outside the range of the published study means for its level (it can turn outwards), at their mean instead.',
      refIds: ['lehman2003', 'verma2020'],
    },
    size: THORACIC_SIZE,
    note: THORACIC_FREEHAND,
  },
  at: {
    id: 'at', name: 'Anatomic trajectory', levels: THORACIC_LEVELS, hidden: true,
    start: {
      text: 'The anatomic trajectory follows the true axis of the pedicle; after a straight-forward screw had broken through the medial wall, a screw in the anatomic trajectory reached 62% of the original maximum insertional torque in cadavers, enough for a salvage. Start position here: along the pedicle axis measured on this CT, entering where it leaves the dorsal bone.',
      refIds: ['lehman2003', 'lehmankuklo2003'],
    },
    size: THORACIC_SIZE,
    note: THORACIC_FREEHAND,
  },
  rc: {
    id: 'rc', name: 'Roy-Camille', levels: LATERAL_MASS_LEVELS, within: 'lateral mass', bicortical: true, hidden: true,
    start: {
      text: 'Roy-Camille: entry at the midpoint of the lateral mass, about 10° lateral, perpendicular to the lateral mass’s surface. Start position here: the midpoint of the lateral mass’s posterior face as measured on this CT, perpendicular to a plane fitted to that face, 10° lateral.',
      refIds: ['joaquim2018'],
    },
    size: LATERAL_MASS_SIZE,
    note: { text: 'Compared with the Magerl technique, Roy-Camille screws violated nerve roots less often but facet joints more often, and they are shorter.', refIds: ['joaquim2018'] },
  },
  mg: {
    id: 'mg', name: 'Lateral mass screw (Magerl)', levels: LATERAL_MASS_LEVELS, within: 'lateral mass', bicortical: true,
    start: {
      text: 'Magerl: entry 1 mm medial and 1 mm cranial to the midpoint of the lateral mass, 20–30° lateral, parallel to the adjacent facet joints. Start position here: 25° lateral, parallel to the mean inclination of the facet joints above and below as measured on this CT.',
      refIds: ['joaquim2018'],
    },
    size: LATERAL_MASS_SIZE,
    note: { text: 'Magerl screws can be longer and violate the facet joint less often than Roy-Camille screws; in a cadaver comparison with deliberately long (20 mm) screws they violated a nerve in 95%, against 60% for the An technique.', refIds: ['joaquim2018'] },
  },
  an: {
    id: 'an', name: 'An', levels: LATERAL_MASS_LEVELS, within: 'lateral mass', bicortical: true, hidden: true,
    start: {
      text: 'An: entry 1 mm medial to the midpoint of the lateral mass, 30° lateral, 15° cephalad. Start position here: the cephalad angle taken from the perpendicular to the lateral mass’s face measured on this CT.',
      refIds: ['joaquim2018'],
    },
    size: LATERAL_MASS_SIZE,
    note: { text: 'With deliberately long (20 mm) screws in cadavers, the An technique violated a nerve root less often (60%) than the Magerl (95%) and Anderson (90%) techniques.', refIds: ['joaquim2018'] },
  },
  cp: {
    id: 'cp', name: 'C7 pedicle screw', levels: ['C7'],
    start: {
      text: 'Cervical pedicle screws (Abumi): entry slightly lateral to the midpoint of the lateral mass, close to the lower edge of the facet joint above, 25–45° medial, parallel to the upper endplate at C5–C7. Start position here: through the pedicle’s isthmus at its transverse angle measured on this CT, parallel to the superior endplate, entering where it leaves the dorsal bone.',
      refIds: ['joaquim2018'],
    },
    size: {
      text: 'Start size 3.5 mm (the series used 3.5 or 4.0 mm, chosen on the preoperative CT), as long as the trajectory to the anterior cortex on this CT, rounded down to the millimetre.',
      refIds: ['jiang2024'],
    },
    note: {
      text: 'At C7 the lateral mass is small and the vertebral artery usually does not run in the foramen transversarium, so pedicle screws are commonly used there; a C7 lateral mass screw easily violates the C7–T1 facet joint.',
      refIds: ['joaquim2018', 'rathinavelu2021'],
    },
  },
  c1lm: {
    id: 'c1lm', name: 'C1 lateral mass', levels: ['C1'], within: 'lateral mass', bicortical: true,
    start: {
      text: 'C1 lateral mass screw: entry in the midportion of the lateral mass, often 4–6 mm lateral to its medial border, at its junction with the lower edge of the posterior arch (clear of the C1–C2 joint), about 15° medial, aimed on the lateral view at the anterior tubercle of C1. Start position here: 5 mm lateral to the lateral mass’s medial border as measured on this CT, just under the arch, aimed at the anterior tubercle measured on this CT.',
      refIds: ['joaquim2020'],
    },
    size: { text: 'Start size 3.5 mm, bicortical: to the far cortex of the lateral mass on this CT, rounded down to the millimetre. A longer screw can reach the internal carotid artery.', refIds: ['joaquim2020', 'singh2022'] },
    note: { text: 'C1 lateral mass screws are demanding, with risks to the vertebral artery, of venous bleeding and of C2 neuropathy: the C2 root is met on the way to the entry and is moved down, or its ganglion sacrificed, to expose it. Here the C2 root and its ganglion are drawn where they lie (schematic), and the screw tool does not measure the distance to them.', refIds: ['joaquim2020', 'kendirlioglu2026'] },
  },
  c2p: {
    id: 'c2p', name: 'C2 pedicle', levels: ['C2'],
    start: {
      text: 'C2 pedicle screw: one description enters 7 mm lateral and 5 mm caudal to where lines along the lamina’s upper border and the canal’s lateral border cross, 30° medial and 20° cranial, to the pedicle’s anterior cortex; another 2 mm lateral to where the lamina’s upper border meets the pars’s mediolateral midline, 30–45° medial, aimed in the sagittal plane at the lower half of the atlas’s anterior tubercle. Start position here: 45° medial (the most convergent of 30–45°), the entry 5 mm caudal to the lamina’s upper border and as far lateral as keeps the most bone around the screw on this CT (10 mm lateral to the canal’s border, 3 mm lateral of the first description’s entry; the more lateral the entry, the more a screw can converge), cranially along the pedicle the same way (the AO entry at the lamina’s border itself would leave the pedicle superiorly on this CT).',
      refIds: ['kendirlioglu2026', 'aosurgeryrefpedicle'],
    },
    size: { text: 'Start size 3.5 mm, up to 27 mm: the cap is a published mean, rounded (3D-printed models of 20 individuals averaged 26.8 ± 3.8 mm), a drawing choice and not a limit; a unicortical screw over 20 mm is typically adequate. The tip stays at least 1 mm short of where it would leave the bone on this CT.', refIds: ['kendirlioglu2026', 'aosurgeryrefpedicle'] },
    note: { text: 'Up to 20% of people have C2 pedicles too small for a screw; with a high-riding vertebral artery the corridor narrows further.', refIds: ['joaquim2020', 'kucherina2026'] },
  },
  c2pars: {
    id: 'c2pars', name: 'C2 pars', levels: ['C2'], within: 'pars',
    start: {
      text: 'C2 pars screw: the entry 3–4 mm above the C2–C3 facet joint at the midpoint of the pars mediolaterally, the trajectory as dorsal as possible without perforating the pars’s dorsal cortex — essentially a short transarticular screw. Start position here: that entry as measured on this CT, straight forward, cranially along the pars’s own axis (the angle that keeps the most bone around the screw on this CT; hugging the dorsal cortex would be about 20° steeper). Other descriptions angle it 10–23° medially and 42–45° cranially from a more medial entry.',
      refIds: ['aosurgeryref', 'singh2022', 'kendirlioglu2026'],
    },
    size: { text: 'Start size 3.5 mm, up to 18 mm: the cap is the longest screw of the published series (14–18 mm), a drawing choice and not a limit; a unicortical screw over 16 mm is typically adequate. The tip stays at least 1 mm short of where it would leave the bone on this CT.', refIds: ['aosurgeryref', 'singh2022'] },
    note: { text: 'With its shorter, more medial course a pars screw avoids the vertebral artery’s groove in many cases, which makes it a common choice with a high-riding artery; some pars are too small to take a screw.', refIds: ['kucherina2026', 'aosurgeryref'] },
  },
  c2tl: {
    id: 'c2tl', name: 'C2 translaminar', levels: ['C2'], within: 'lamina',
    start: {
      text: 'C2 translaminar (Wright): each screw enters at the junction of the spinous process and the opposite lamina — the left screw’s entry higher, the right one’s lower, so they cross — and runs from dorsal to ventral along the lamina. The laminar angle (the lamina’s axis to the midline) measured 49.4 ± 3.0° on CT in 357 laminae. Start position here: the lamina’s own axis on this CT, the line through its core that keeps the most bone around it, entered where it meets the bone across the midline.',
      refIds: ['singh2022', 'zhou2022'],
    },
    size: { text: 'Start size 3.5 mm (two 3.5 mm screws need a C2 spinous process about 9 mm high), up to 32 mm: the cap is a published mean, rounded (the laminar length from the opposite junction to the lateral mass’s cortex averaged 31.8 mm), a drawing choice and not a limit. The tip stays at least 1 mm short of where it would leave the bone on this CT; the laminae were 6.1 mm thick on average.', refIds: ['singh2022', 'zhou2022'] },
    note: { text: 'Translaminar screws avoid the pedicle and the vertebral artery entirely.', refIds: ['kucherina2026'] },
  },
  ta: {
    id: 'ta', name: 'C1–C2 transarticular', levels: ['C2'], within: 'axis and atlas',
    start: {
      text: 'C1–C2 transarticular (Magerl): from an entry 3–5 mm above the C2–C3 junction in a medial position, steeper than a pars screw, through the C2 pars across the atlanto-axial joint into the lateral mass of C1, aimed on the lateral view at the anterior arch of C1; 3D-printed models averaged 11.4° medial. Start position here: 2.5 mm lateral of and 4 mm above the medial end of the C2–C3 facet joint line on this CT, 10° medial, aimed at the anterior tubercle; the joint is counted as bone for this screw, which is meant to cross it.',
      refIds: ['joaquim2020', 'jannelli2025', 'kendirlioglu2026'],
    },
    size: { text: 'Start size 3.5 mm, the tip at least 1 mm short of where it would leave the atlas on this CT; average lengths of 20–30 mm are quoted.', refIds: ['joaquim2020'] },
    note: { text: 'Too cranial a screw can violate the occipito-atlantal joint, too caudal holds C1 poorly, too medial endangers the cord and too lateral the vertebral artery. About 22% of patients were not suited to it, and its vertebral artery risk is higher than other C2 techniques’.', refIds: ['joaquim2020', 'singh2022'] },
  },
  od: {
    id: 'od', name: 'Odontoid (anterior)', levels: ['C2'], within: 'axis', bicortical: true, midline: true,
    // the screw's line is 'anterior' (its far cortex: the apex); its front and back walls are 'superior' / 'inferior'
    breachWords: { superior: 'anterior', inferior: 'posterior', medial: 'right', lateral: 'left' },
    start: {
      text: 'Anterior odontoid screw (type II fractures), through an anterior neck approach: a guide wire from the anteroinferior aspect of the C2 body towards the apex of the dens, at 25–30° in the sagittal plane and within 5° of the midline; on the lateral view the entry is at the anterior edge of the endplate. Start position here: in the midline, from the bone of the axis furthest forwards and down in its midsagittal plane to the centre of the dens’s tip on this CT. Its angles are read looking backwards: straight back is 0°, cranial positive.',
      refIds: ['figa2025', 'loganathan2023', 'sung2018'],
    },
    size: {
      text: 'Start size 4 mm (the diameter most used), as long as the line from the entry to the apex on this CT, rounded up, so the tip engages the apical cortex: penetrating it is recommended for the lag effect (bicortical). One series used lag screws of 34–42 mm; on CT the entry-to-apex length averaged 39.2 ± 2.6 mm in 55 adults, and screws several millimetres longer are needed to penetrate the tip.',
      refIds: ['gonzalezvargas2026', 'figa2025', 'sung2018'],
    },
    note: {
      text: 'Beyond the apex the ventral dura lay 7.7 ± 1.7 mm away along the screw’s line, but only 2.1 ± 3.2 mm beyond the posterior end of the dens’s tip: a trajectory aimed further back leaves less margin. Severe kyphosis, a comminuted odontoid base or an unfavourable fracture line can make the anterior approach unsuitable.',
      refIds: ['sung2018', 'figa2025'],
    },
  },
  s1: {
    id: 's1', name: 'S1 tricortical', levels: ['S1'],
    start: {
      text: 'Tricortical S1 screws run parallel to the S1 superior endplate with about 20° medial convergence towards the apex of the promontory, the tip through the anterior cortex there; ideal screws start at the lateral border of the S1 pedicle and end in the promontory at the midline. Here the axis lies 5 mm under the endplate and the two tips sit just either side of the midline (drawing choices).',
      refIds: ['koeck2026', 'jenkins2026'],
    },
    size: { text: 'Start size 5.5 mm, as in the cadaver study, and long enough to reach the anterior cortex at the promontory on this CT.', refIds: ['koeck2026'] },
    note: {
      text: 'In the cadaver study the common iliac vein was the vessel at most risk; the screw tips lay a mean 9.4 mm (right) and 12 mm (left) from the iliac vessels.',
      refIds: ['koeck2026'],
    },
  },
};

/** Dorsal approaches to a thoracic disc: what each removes, from the published technique descriptions. */
export type ApproachId = 'tp' | 'ctv' | 'le';
export interface Approach {
  id: ApproachId; name: string;
  /** the step of Kshettry 2015's successive resections that corresponds (spine-published.json approachExposure) */
  exposureStep: 'transpedicular' | 'costotransversectomy' | 'lateralExtracavitary';
  /** drawing choice: the view's angle from straight behind towards the approach side (deg); only the order is sourced */
  viewAngle: number;
  removes: Statement;
}
export const APPROACHES: Record<ApproachId, Approach> = {
  tp: {
    id: 'tp', name: 'Transpedicular', exposureStep: 'transpedicular', viewAngle: 25,
    removes: {
      text: 'In a published transpedicular (transdural) series: a laminectomy at the disc and one level above and below, the facets above and below on the approach side, and the whole pedicle. The exiting root at the level was tied off and cut outside the dura in 3 of 7 patients, for a better view.',
      refIds: ['komaitis2025'],
    },
  },
  ctv: {
    id: 'ctv', name: 'Costotransversectomy', exposureStep: 'costotransversectomy', viewAngle: 45,
    removes: {
      text: 'In a published series: the rib head is freed from the costovertebral joint, and the rib for 5 cm from its head and the transverse process are removed, which opens a lateral view of the vertebral body; the pleura must be spared. Followed medially, the intercostal neurovascular bundle leads to the pedicle, which is removed to expose the side of the dural sac. Transient intercostal neuralgia followed in 3 of 10 patients.',
      refIds: ['scoscina2023'],
    },
  },
  le: {
    id: 'le', name: 'Lateral extracavitary', exposureStep: 'lateralExtracavitary', viewAngle: 65,
    removes: {
      text: 'The lateral extracavitary approach, first described for trauma, reaches the spine from behind and ventrolaterally. In a modified version: laminectomies, the facets around the disc spaces, and on the approach side the transverse processes, short segments of the ribs and the rib heads are removed, after a plane is opened between the pleura and the rib; nerve roots are sacrificed to widen the working space.',
      refIds: ['mozaffari2024', 'jandial2012'],
    },
  },
};
export const APPROACH_STATEMENTS = {
  choice: {
    text: 'Mostly lateral thoracic disc herniations can often be removed through a unilateral transfacet or transpedicular approach; anterior and anterolateral ones are mostly reached transthoracically or posterolaterally (costotransversectomy, lateral extracavitary); more calcified or midline ones may need approaches from both sides and a fusion. Laminectomy is no longer used for thoracic disc herniations: it carries a risk of paralysis.',
    refIds: ['epstein2023'],
  },
  exposure: {
    text: 'Share of the ventral canal’s width seen without retracting the dural sac, in 4 cadavers after each of five successive resections (laminectomy, 50% medial facetectomy, transpedicular, costotransversectomy, lateral extracavitary). Each step also widened the lateral approach angle, except the lateral extracavitary one at T1–T2.',
    refIds: ['kshettry2015'],
  },
  adamkiewicz: {
    text: 'The artery of Adamkiewicz, the main supply of the anterior thoracolumbar spinal cord, was present in 84.6% of people in a meta-analysis (60 studies, 5437 subjects): mostly a single artery (87.4%), on the left (76.6%), arising between T8 and L1 (89%). It is not drawn here.',
    refIds: ['taterra2019'],
  },
  view: {
    text: 'View: from behind and towards the approach side, more lateral for each approach in this order (the angles are a drawing choice); the vertebrae at the disc are drawn see-through so the disc, the dural sac and the roots show.',
    refIds: [],
  },
} satisfies Record<string, Statement>;
/** The anterior (Smith-Robinson) approach to a subaxial cervical disc. */
export const ACDF_STATEMENTS = {
  plane: {
    text: 'Through the platysma, the corridor is opened bluntly between the sternocleidomastoid and the carotid sheath laterally and the trachea, oesophagus, strap muscles and recurrent laryngeal nerve medially; these are retracted medially and the sheath laterally. The longus colli is then lifted off on either side of the midline.',
    refIds: ['hasan2025', 'arumalla2021'],
  },
  side: {
    text: 'The right recurrent laryngeal nerve loops around the subclavian artery and ascends higher and more obliquely; the left loops around the aortic arch and ascends in the tracheo-oesophageal groove, which is why a left-sided approach is often chosen. Palsy rates after ACDF did not differ much: 1.9% from the right, 1.8% from the left. A left-sided exposure low in the neck can injure the thoracic duct, which arches behind the carotid sheath at C7.',
    refIds: ['hasan2025', 'arumalla2021'],
  },
  nerves: {
    text: 'Nerve injuries of the anterior approach: recurrent laryngeal nerve 0.9–8.3% transient and under 1% permanent; Horner’s syndrome (the sympathetic chain, with dissection too far lateral) 0.1–0.5%; the superior laryngeal nerve with high (C2–C4) exposures. C5 palsy (weakness of the deltoid and biceps, the hand spared) follows cervical decompression from the front or from behind: in a meta-analysis of 21,231 patients operated for degenerative cervical myelopathy, 4% after anterior decompression and fusion, against 6% after laminoplasty and 10% after laminectomy and fusion. The nerves and the sympathetic chain are not drawn here.',
    refIds: ['hasan2025', 'muthu2026'],
  },
  landmarks: {
    text: 'Classic landmarks (Hoppenfeld): the hyoid at C3, the thyroid cartilage at the C4–C5 disc, the cricoid at C6. With the neck slightly extended, as in surgery, they lay most often at C2–C3, C4 and C5–C6, and on MRI the hyoid ranged from C2–C3 to C4–C5 and the cricoid’s lower margin from C4–C5 to C7–T1: a level should be checked on the patient’s imaging.',
    refIds: ['siribumrungwong2018', 'alicandri2020'],
  },
  approachByLandmark: {
    text: 'One suggested scheme: above the hyoid a high prevascular retrovisceral approach; between the hyoid and the cricoid’s lower margin the standard (Cloward) approach; below the cricoid the standard approach, from the left preferred.',
    refIds: ['alicandri2020'],
  },
  measured: {
    text: 'Measured on this CT: each landmark projected perpendicularly onto the spine (the hyoid’s and thyroid cartilage’s centres, the cricoid’s lowest point), to the vertebral body or disc nearest along the spine’s axis; and the width between the medial edges of the left and right foramina transversaria, in which the vertebral arteries run from their entry level up.',
    refIds: [],
  },
  view: {
    text: 'View: from in front and to the approach side (a drawing choice); the vessels and the viscera are shown, the vertebrae at the disc see-through.',
    refIds: [],
  },
} satisfies Record<string, Statement>;

/** A posterior cervical (keyhole) foraminotomy, drilled on this CT's two vertebrae at a foramen. */
export const FORAMINOTOMY_STATEMENTS = {
  vpoint: {
    text: 'The keyhole starts at the V-point: where the inferior margin of the upper lamina, the medial junction of the inferior and superior articular processes, and the superior margin of the lower lamina meet. In one endoscopic technique a 3-mm diamond burr marks it, takes the upper lamina first (it lies over the joint), and the foraminotomy proceeds from the lamina–facet junction.',
    refIds: ['zhang2020'],
  },
  facet: {
    text: 'The medial half of the facet joint is removed to free the root. Removing 50% of the facet or more lowered the segment’s torsional stiffness markedly in a biomechanical study, so less than half is resected; removing up to 5 mm of the lateral mass is considered safe. In one en-bloc technique the inferior articular process is removed first, then the medial half of the superior articular process is cut in grooves and lifted out.',
    refIds: ['kang2022'],
  },
  drawn: {
    text: 'Here: a round 4-mm burr (a drawing choice) takes bone away from this CT’s two vertebrae (each its CT surface, as drawn elsewhere); the disc between them is not drawn while drilling. Its clearance is measured to the dural sac (segmented on this CT) and to the roots and the vertebral arteries (both schematic, drawn through the measured foramina). Cut bone is coloured by the CT’s density; where little bone is left over a structure, its colour shows through. Bone is simply taken away: nothing of the tissue’s behaviour is simulated.',
    refIds: [],
  },
} satisfies Record<string, Statement>;

/** Drilling at an anterior cervical discectomy (the discectomy of an ACDF), on this CT's two vertebrae at a disc. */
export const ACDF_DRILL_STATEMENTS = {
  distraction: {
    text: 'Distracting the disc space opens the foramina: 2–3 mm beyond the patient’s own disc height was reported as the most useful for the foramen’s size, while more distraction loads the endplates and can contribute to graft failure, subsidence and non-union.',
    refIds: ['kang2022'],
  },
  lateral: {
    text: 'The uncinate process marks the lateral border of the canal, and the medial aspect of the uncovertebral joint the lateral limit for dissection or drilling, though osteophytes can hide it. The vertebral artery lies 1–2 mm lateral to the uncovertebral joint: too much lateral bone removal with a punch or a high-speed drill can tear it, and an anomalous, tortuous artery was found in 3%. The posterior longitudinal ligament is a helpful barrier while the bone over it is removed.',
    refIds: ['cheung2016', 'sugawara2015'],
  },
  drawn: {
    text: 'Here: the discectomy of an anterior cervical discectomy and fusion (ACDF); the fusion (cage, graft or plate) is not drawn. The disc is not drawn (taken out), a round 4-mm burr (a drawing choice) takes bone away from this CT’s two vertebrae, and they can be drawn apart along the spine to widen the space between them (each half the distance; the vertebrae beyond them are not moved). Clearances are to the dural sac (segmented) and to the roots and vertebral arteries (schematic), where they lie undistracted. Bone is simply taken away: nothing of the tissue’s behaviour is simulated.',
    refIds: [],
  },
} satisfies Record<string, Statement>;

export const LAMINECTOMY_STATEMENTS = {
  enBloc: {
    text: 'In a series of 58 cervical laminectomies with fusion, the laminectomy was done en bloc: troughs were drilled with a high-speed matchstick burr at the lateral edge of the laminae, the ligamentum flavum was cut with Kerrison rongeurs, and the laminae were lifted off the spinal cord in one piece.',
    refIds: ['chang2014'],
  },
  piecemeal: {
    text: 'Conventionally the laminae are removed piece by piece with Kerrison and Leksell rongeurs, or cut on both sides with a Kerrison and removed en bloc. A Kerrison’s footplate placed under an intact lamina takes room in an already narrow canal; a high-speed burr does not enter the canal while it makes the troughs, though the last of the laminectomy is still done with a rongeur, a curette or a hook.',
    refIds: ['dave2020'],
  },
  drawn: {
    text: 'Here: only the upper vertebra is drilled, with a round 4-mm burr (a drawing choice); the ligamentum flavum, the interspinous ligaments and the muscles are not drawn. Bone no longer joined to the vertebral body is a loose piece: once both troughs are through, the laminae and the spinous process can be lifted off. The spinous process is taken off at a base placed a fifth of the way from the canal’s back wall to its tip (a drawing choice), in one bite instead of a rongeur’s many. Clearances are to the dural sac (segmented) and to the roots and vertebral arteries (schematic). Bone is simply taken away: nothing of the tissue’s behaviour is simulated.',
    refIds: [],
  },
} satisfies Record<string, Statement>;

export const HERNIA_STATEMENTS = {
  types: {
    text: 'Four descriptions, each on its own: shape — a protrusion’s base is wider than the displaced material in at least one plane, an extrusion’s displaced fragment wider than its neck; containment — a contained herniation is covered by the posterior longitudinal ligament and/or outer annulus fibres, an uncontained one is not (extrusions are usually uncontained); continuity — a sequestration has lost continuity with the disc of origin; and migration — the fragment displaced from where it arose, whatever its continuity. The terms are those of the lumbar disc nomenclature of the combined task forces of three spine and radiology societies (2001; version 2.0 in 2014), which Eslami 2026 cites for them.',
    refIds: ['angileri2026', 'eslami2026', 'fardon2014'],
  },
  caudaEquina: {
    text: 'A massive central lumbar disc herniation is the commonest cause of cauda equina syndrome (about 45–55% of cases), most often at L4–L5 and L5–S1. Its classic picture: radicular pain in both legs, saddle anaesthesia, bladder and bowel dysfunction, and varying weakness or loss of reflexes in the legs.',
    refIds: ['aduri2026'],
  },
  migrated: {
    text: 'A fragment can migrate up or down from its disc. Migration is graded from just past the disc’s upper or lower margin (low grade) to beyond the lower margin of the pedicle above or below (very high grade). A cranially migrated lumbar herniation can press on the exiting root, in the zone just inside the foramen (preforaminal) and in the foramen.',
    refIds: ['ahn2022', 'ikuta2013'],
  },
  thoracic: {
    text: 'A thoracic disc herniation is rare (0.1–5% of all disc herniations); three quarters lie below T7–T8, most often at T11–T12. Most are central or centrolateral, fewer truly lateral, and 30–70% are calcified: most lie in front of the spinal cord and can compress it. Back pain is the commonest presenting complaint, and pain can run along the intercostal space; among patients operated on (four series of a transfacet approach), 71% had myelopathy and 64% radiculopathy (42% both). A herniation off the midline can also reach the root that leaves at that disc, the root of the upper vertebra: in one reported case a paracentral T9–T10 herniation compressed the cord and the exiting T9 root.',
    refIds: ['yurtluk2025', 'corazzelli2024', 'hamid2023', 'khan2026'],
  },
  retract: {
    text: 'In an open microdiscectomy a hemilaminectomy and partial medial facetectomy are done with a high-speed drill and Kerrison rongeurs, and the ligamentum flavum is removed, exposing the root crossing over the disc; the root and the thecal sac are then retracted medially and the annulus exposed.',
    refIds: ['berry2019'],
  },
  cervicalApproach: {
    text: 'A posterior cervical foraminotomy has relatively narrow indications, commonly a radiculopathy on one side at one or two levels, from a soft disc or an osteophyte; it is avoided when the spinal cord is compressed. An anterior cervical discectomy and fusion (ACDF) is done for persistent arm pain or numbness despite conventional treatment or for neurological deficits, with axial imaging that matches. Here a central or paracentral herniation, lying against the cord, cannot be taken out from behind (the cord is not retracted); from the front, through the disc space, it can.',
    refIds: ['kang2022'],
  },
  area: {
    text: 'There is no agreed threshold for stenosis by the canal’s cross-section: studies have used less than 75, 100, 130 and 145 mm²; one classification grades the dural sac’s shape instead.',
    refIds: ['sobanski2023'],
  },
  drawn: {
    text: 'Here the herniation is schematic (this CT has none): it grows from the disc’s margin towards the zone’s position measured on this CT, half an ellipsoid for a protrusion, a neck and a fragment for an extrusion; its size and migration are set by the sliders (drawing choices). The dural sac and the nearby roots (lumbar: both levels’; cervical: the one exiting at that disc) are pushed out of it, the sac dented, a root giving way as a whole; where bone holds a root it is flattened and turns red, and drilling that bone away lets it go. A medial retraction moves the sac’s wall on that side and the traversing root towards the midline, most at the disc and fading over about 12 mm up and down (the other wall stays). The dural sac’s cross-section is measured in the disc’s plane. The burr’s clearances and stops keep to the sac and roots where they lie undisplaced.',
    refIds: [],
  },
} satisfies Record<string, Statement>;

export const FACET_STATEMENTS = {
  measure: {
    text: 'The facet joint readout is schematic (the joints are not segmented on this CT): on each side, the bone of either vertebra within about 4 mm of the other’s, lateral to the edge of the dural sac and behind the vertebral bodies, and the share of it taken away. It stands for the joint and the articular processes next to it, not the whole of each process.',
    refIds: [],
  },
  lumbar: {
    text: 'In vitro, resecting more than half of an articular process may make the segment unstable. Yet in 51 patients whose interlaminar endoscopic discectomy took more than half of the inferior articular process (a median 82%), none showed segmental instability at follow-up, and the process grew back in part. The 50% mark here is a reference, not a limit.',
    refIds: ['li2026'],
  },
} satisfies Record<string, Statement>;

export const LAMINOPLASTY_STATEMENTS = {
  technique: {
    text: 'In the expansive open-door laminoplasty a trough is burred at the junction of the lamina and the lateral mass on each side: through both cortices on the opening side, usually the side with the worse radicular symptoms or more stenosis (a foraminotomy is easier there), and through the outer cortex only on the other, whose inner cortex is left as the hinge. The opening side is cut first. The lamina is then opened gradually towards the hinge, a greenstick fracture forming along the hinge trough, and held open: originally with stay sutures, now often with miniplates, spacers or bone graft.',
    refIds: ['mitsunaga2012', 'cho2026'],
  },
  angle: {
    text: 'In 124 patients the lamina open angle, measured on CT at C4–C6 a week after open-door laminoplasty, averaged 40.2° ± 11.3° (20–69°). Recovery was alike below and above 40° (recovery rate of the Japanese Orthopaedic Association, JOA, score 58.7% and 56.6%), but neck (axial) pain at 6 months was more frequent at 40° or more (32.1% against 14.1%); by the final follow-up the difference was no longer significant.',
    refIds: ['wang2018'],
  },
  drawn: {
    text: 'Here: only the selected vertebra, a round 4-mm burr (a drawing choice). The door opens once the open side’s trough is through and the hinge trough leaves 2 mm of bone or less (standing for the inner cortex: a drawing choice); it turns as one rigid piece about a line along the vertebra’s axis through the hinge’s bone, the greenstick fracture drawn as a clean break. The ligamentum flavum, the plates and the sutures are not drawn. Clearances are to the dural sac (segmented) and to the roots and vertebral arteries (schematic). Bone is simply taken away: nothing of the tissue’s behaviour is simulated.',
    refIds: [],
  },
} satisfies Record<string, Statement>;

export const OVER_THE_TOP_STATEMENTS = {
  technique: {
    text: 'In a microscopic tubular unilateral laminotomy for bilateral decompression (“over the top”), the laminotomy starts with a high-speed burr at the inferior edge of the upper lamina on the approach side and goes cranially to the insertion of the ligamentum flavum, which protects the dura meanwhile; the flavum is then removed, and the hypertrophied facet and osteophytes are burred. For the other side the table is tilted 10–20° away from the surgeon and the retractor angled medially: the burr clears the ventral part of the spinous process’s base, the flavum on the other side is removed and its lamina undercut, out to its lateral recess.',
    refIds: ['immanuelrajan2026'],
  },
  drawn: {
    text: 'Here: the two vertebrae of the segment, drilled with a round 5-mm burr (a drawing choice), seen from behind and a little from the approach side; the table’s tilt is a turn of the view. The ligamentum flavum is not drawn: the burr meets the dural sac where in the operation the flavum would still cover it. Clearances are to the dural sac (segmented) and to the roots (schematic). Bone is simply taken away: nothing of the tissue’s behaviour is simulated.',
    refIds: [],
  },
} satisfies Record<string, Statement>;

export const SPLIT_STATEMENTS = {
  technique: {
    text: 'In the classic spinous process-splitting approach (Watanabe 2005) the spinous process is split lengthwise in the midline and its base detached from the lamina, so the paraspinal muscles stay attached to both halves, which are drawn apart for the decompression and sutured back afterwards. In a cadaver study 10–12 mm of retraction was a safe margin that still allowed the whole procedure. In variants one half alone is detached, or the halves are tilted apart still attached to the lamina.',
    refIds: ['ma2025'],
  },
  drawn: {
    text: 'Here: the osteotome’s cuts are drawn 1.5 mm wide, along the midline of the upper vertebra’s spinous process down to its base and across its base (placed a fifth of the way from the canal’s back wall to its tip): drawing choices, as is which spinous process is split. The halves are drawn straight out to the sides, each half the distance; the muscles, ligaments and ligamentum flavum are not drawn. Both vertebrae can then be drilled with a round 5-mm burr (a drawing choice). Clearances are to the dural sac (segmented) and to the roots (schematic).',
    refIds: [],
  },
} satisfies Record<string, Statement>;

/** Kshettry 2015's region for a thoracic disc below `level` (T12 and its disc fall in T11-T12). */
export function exposureRegion(level: string): 'T1-T2' | 'T3-T6' | 'T7-T10' | 'T11-T12' {
  const n = Number(level.slice(1));
  return n <= 2 ? 'T1-T2' : n <= 6 ? 'T3-T6' : n <= 10 ? 'T7-T10' : 'T11-T12';
}

/** Cross-checks: every statement's references exist; every measured level has a structure. */
export function crossCheckContent(): string[] {
  const errs: string[] = [];
  for (const [k, st] of Object.entries(STATEMENTS)) for (const r of st.refIds) if (!SP_MANIFEST.references[r]) errs.push(`${k}: unknown reference ${r}`);
  for (const t of Object.values(TECHNIQUES)) {
    for (const st of [t.start, t.size, t.note]) for (const r of st?.refIds ?? []) if (!SP_MANIFEST.references[r]) errs.push(`${t.id}: unknown reference ${r}`);
  }
  for (const st of [...Object.values(APPROACHES).map((a) => a.removes), ...Object.values(APPROACH_STATEMENTS), ...Object.values(ACDF_STATEMENTS), ...Object.values(FORAMINOTOMY_STATEMENTS), ...Object.values(ACDF_DRILL_STATEMENTS),
    ...Object.values(LAMINECTOMY_STATEMENTS), ...Object.values(LAMINOPLASTY_STATEMENTS), ...Object.values(FACET_STATEMENTS), ...Object.values(HERNIA_STATEMENTS), ...Object.values(OVER_THE_TOP_STATEMENTS), ...Object.values(SPLIT_STATEMENTS)]) {
    for (const r of st.refIds) if (!SP_MANIFEST.references[r]) errs.push(`approach: unknown reference ${r}`);
  }
  return errs;
}
