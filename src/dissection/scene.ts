import type { V3 } from '../state';
import type { Look } from '../viewer/materials';
import { makeCatalog, type SceneSource } from '../viewer/scene';
import { geomOf, kindOf, LM, SB, SB_MANIFEST } from '../skullbase';
import { FLOOR_CUT_MM, SB_GROUP } from '../skullbase/groups';
import { skullPlan, skullScene, type SkullPlan } from '../skullbase/scene';
import { boneOf, DX_LANDMARKS, DX_STRUCTURES, dxSideOf, PIECE_OF, registerDissectionData, stageIds, type DxSide } from './bone';
import { CCJ, CCJ_LABEL_NEAR, CCJ_STRUCTURES } from './ccj';
import { DEFAULT_APPROACH, DISSECTION_APPROACH, stepOf } from './index';
import type { DissectionState } from './state';
import type { Approach, BoneStage, Step } from './types';

registerDissectionData();

/**
 * The dissection page's 3D view, planned from a step's data on the skull base model (v3): the approach's own view in
 * the skull base module (skullPlan), then
 * - the step's landmarks highlighted (drawn in full, outlined and shown through what covers them, labelled by the page),
 *   everything else of the view dimmed but present (the 'context' look);
 * - the structures at risk in the one warning style (ScenePlan.warn);
 * - the bone, in stages on both sides (types.ts BoneStage; src/dissection/bone.ts: cut on each side from its own
 *   landmarks and sinuses): before the first stage the skull is whole; from a step that takes a stage on, the side's copies
 *   of the cut bones stand in for the whole ones, the stages taken are drawn see-through as in the skull base module's
 *   views and the stages still to come as bone; before the step that takes the next stage, that piece is outlined in
 *   the "to be removed" colour (ScenePlan.toRemove). A piece that is only ever outlined (the far lateral's condylar
 *   extension) is drawn as bone and outlined where a step names it;
 * - the specimen display: the brain, brainstem and cerebellum hidden, the vault opened with the skull base module's
 *   horizontal cut (FLOOR_CUT_MM, its "cut away above the cranial floor");
 * - the calvarium removed (the supine approaches): the same, with the camera above, looking down into the fossa of the
 *   side shown (aboveAim) as the view's own camera.
 * A step drawn on the craniocervical model (Step.scene 'ccj': the far lateral approach's steps 1 and 2) draws that model
 * alone, in its own frame (ccjPlan): the skull base model is not drawn with it.
 */

export interface DissectionPlan extends SkullPlan {
  step: number;
  /** the next stage of bone, for the legend's row, also while its outline is turned off (toRemove is then left out) */
  toRemoveRow?: string[];
  /** on a plan with no camera aim of its own (the craniocervical steps): the place its structures in `ids` are labelled
   * at their point nearest (the framing centre) among the points the step's own view shows them at (Viewer.anchorFor's
   * `seen`), the others at their centroid (the page's labels; on the skull base model the aim's target, for the nerves
   * and vessels) */
  labelNear?: { at: V3; ids: string[] };
}

/** What the legend's "To be removed" row hides when its eye is closed: the outline only, never the piece of bone it
 * outlines (the piece is the bone still drawn at that step: hiding it showed the bone as already removed, the review's
 * MOD-5). Kept in the link's hidden ids like any other row's. */
export const TO_REMOVE_OUTLINE = 'dx_to_remove_outline';

/** the vault's cut in the specimen display: the skull base module's own cut-away above the cranial floor (mm above the
 * hypophysial fossa) */
export const SPECIMEN_CUT_MM = FLOOR_CUT_MM;

/** The vault's cut with the calvarium removed (the supine approaches): 32 mm in the model's frame, whose zero is the
 * hypophysial fossa (landmark z 0.4 mm). It has to leave the whole floor of the anterior and middle fossae, the clinoids
 * and the petrous ridge. Measured on this model's meshes (the right side's upward-facing surfaces, normal z above 0.6,
 * below 60 mm; the dissection module's M3 work of 15 December 2026): the frontal bone's orbital roof rises to 29.6 mm
 * (at y 20 to 30 mm), the sphenoid's greater wing to 25.1 mm and the sphenoid's body to 17.4 mm; the temporal bone's
 * middle fossa floor and petrous ridge stay below 0 mm. Landmarks (sbv3-landmarks.json): anterior clinoid 8.6 mm,
 * lesser wing 17.0 mm, arcuate eminence -7.1 mm, apex of the petrous part -2.3 mm. The skull base module's own floor cut
 * (22 mm, FLOOR_CUT_MM) would slice off the orbital roof's crest; this one stands 2.4 mm above it. Everything higher is
 * vault (the frontal bone's inner wall, the squama, the parietal bone). */
export const CALVARIUM_CUT_MM = 32;

/** what the specimen display hides: a lab's specimen has no brain */
const BRAIN_KINDS = new Set(['brain', 'hindbrain', 'ventricle']);

const side = (s: Pick<DissectionState, 'hemi'>): 'L' | 'R' => (s.hemi === 'L' ? 'L' : 'R');

/** The side the brain's shapes (Step.morphs) are drawn on: the shipped model's shapes are the right side's. */
export const MORPH_SIDE = 'R';

/** Where a stage stands among an approach's stages (-1: before the first). */
const rankIn = (a: Approach, b: BoneStage): number => (b === 'before' ? -1 : stageIds(a.id).indexOf(b));

/** Every id one side of an approach's bone removal draws (its copies, pieces and guide). */
function partsOf(b: DxSide | undefined): string[] {
  if (!b) return [];
  return [...b.copies, ...b.stages.flatMap((x) => [x.bone, x.removed]), ...b.outline.map((x) => x.bone), ...(b.guide ? [b.guide] : [])]
    .filter((x): x is string => !!x);
}

/**
 * A find item's ids that this side shows at a step: a landmark point of the other side is not, nor a piece of bone of
 * the other side's; a stage's piece named as bone is named by its piece drawn removed from the step that takes it on.
 * A skull base module's craniotomy piece is shown on the side whose stages use it (the right retrosigmoid's).
 */
export function idsOnSide(ids: readonly string[], sd: 'L' | 'R', a: Approach, step?: Step): string[] {
  return ids.flatMap((id) => {
    const dside = dxSideOf(id);
    if (dside) {
      if (dside !== sd) return [];
      const pc = PIECE_OF.get(id);
      return pc && step && !step.scene && rankIn(a, step.bone) >= rankIn(a, pc.stage.id) ? [pc.stage.removed] : [id];
    }
    const lm = LM.get(id);
    if (lm) return lm.side === sd || lm.side === 'M' ? [id] : [];
    const st = SB.get(id);
    if (st?.approach) return partsOf(boneOf(a.id, sd)).includes(id) ? [id] : [];
    return st || CCJ.has(id) ? [id] : [];
  });
}

/** The camera with the calvarium removed: looking down into the fossa of the side shown from above, a little behind, so
 * that the front of the head is up on the screen and the floor reads as in the skull base module's cranial floor view
 * (a sideways offset would turn the picture). On the side shown; RAS mm. */
export function aboveAim(focus: V3, sd: 'L' | 'R'): { position: V3; target: V3 } {
  const dir = [0.04 * (sd === 'L' ? -1 : 1), -0.3, 1];
  const n = Math.hypot(...dir), dist = 140;
  return { target: focus, position: focus.map((v, i) => Math.round((v + (dir[i] / n) * dist) * 10) / 10) as V3 };
}

/** The ids a step highlights (all steps' for the overview), on one side. */
export function findIds(a: Approach, step: Step | undefined, sd: 'L' | 'R'): string[] {
  // (the overview draws the skull base model: the craniocervical model's steps are not part of it)
  const items = step ? step.find : a.steps.filter((x) => !x.scene).flatMap((x) => x.find);
  const at = step ?? a.steps[a.steps.length - 1];
  return [...new Set(items.flatMap((f) => idsOnSide(f.ids, sd, a, at)))];
}

/** The camera "from inside": from above the cut, in front of and medial to the step's opening, looking out at the
 * posterior fossa's wall (the vault open: the prone lab's second view). On the side shown; RAS mm. */
export function insideAim(focus: V3, sd: 'L' | 'R'): { position: V3; target: V3 } {
  const dir = [-0.55 * (sd === 'L' ? -1 : 1), 0.55, 0.63];
  const n = Math.hypot(...dir), dist = 120;
  return { target: focus, position: focus.map((v, i) => Math.round((v + (dir[i] / n) * dist) * 10) / 10) as V3 };
}

/** The centre of a set of structures and landmarks on one side (their centroids, as the viewer frames them). */
function centreOf(ids: string[], sd: 'L' | 'R'): V3 | null {
  const pts: V3[] = [];
  for (const id of ids) {
    const lm = LM.get(id);
    if (lm) { pts.push(lm.ras as V3); continue; }
    const c = SB.get(id)?.centroid?.[sd];
    if (c) pts.push(c as V3);
  }
  if (!pts.length) return null;
  return [0, 1, 2].map((i) => pts.reduce((t, p) => t + p[i], 0) / pts.length) as V3;
}

/** How far the "to be removed" outline reaches through the bone in front of it, where the approach's side gives it
 * (Approach.toRemoveReachMm; left out, the viewer's default). */
function reachOf(a: Approach, sd: 'L' | 'R'): { toRemoveReachMm?: number } {
  const r = a.toRemoveReachMm?.[sd];
  return r === undefined ? {} : { toRemoveReachMm: r };
}

/** The step that takes the next stage of bone after this one (none from the approach's last stage on). */
export function nextStageStep(a: Approach, step: Step): Step | undefined {
  return a.steps.find((x) => x.n > step.n && !x.scene && rankIn(a, x.bone) > rankIn(a, step.bone));
}

/**
 * The next stage of bone at a step, drawn "to be removed": before the step that takes it, the pieces that step takes on
 * the side shown (none on the overview or from the approach's last stage on). The retrosigmoid approach: steps 1 to 3
 * show the opening that step 4 takes; the clinoidectomy: step 1 the sphenoid ridge (step 2), steps 2 and 3 the optic
 * canal's roof (step 4), step 4 the clinoid with the strut (step 5); the Kawase approach: steps 1 to 4 the rhomboid.
 */
export function toRemoveOf(a: Approach, step: Step | undefined, sd: 'L' | 'R'): string[] {
  if (!step || step.scene) return [];
  const next = nextStageStep(a, step);
  const b = boneOf(a.id, sd);
  if (!next || !b) return [];
  const r0 = rankIn(a, step.bone), r1 = rankIn(a, next.bone);
  return b.stages.filter((_, i) => i > r0 && i <= r1).map((x) => x.bone ?? x.removed);
}

/**
 * A step on the craniocervical model: that model alone (the skull base model's structures are left out of the plan,
 * so hidden), its bones drawn as bone, the step's landmarks in full and outlined, the rest of it dimmed, the
 * structures at risk in the warning style. No bone stages, no specimen display, no "from inside" camera: the model has
 * no vault and no brain.
 */
function ccjPlan(a: Approach, step: Step, sd: 'L' | 'R'): DissectionPlan {
  const find = new Set(findIds(a, step, sd));
  const looks = new Map<string, Look>();
  for (const st of CCJ_STRUCTURES) looks.set(st.id, st.type === 'bone' || find.has(st.id) ? 'primary' : 'context');
  const soft = [...find].filter((id) => CCJ.get(id)?.type !== 'bone');
  // (the centre the viewer frames, the mean of the landmarks' centroids on the side shown: the artery and C1 are
  // labelled at their point nearest it, not at a centroid off the structure, the verifiers' V3 on batch 1)
  const cs = [...find].flatMap((id) => { const c = CCJ.get(id)?.centroid?.[sd]; return c ? [c] : []; });
  const near = cs.length ? [0, 1, 2].map((i) => cs.reduce((t, c) => t + c[i], 0) / cs.length) as V3 : undefined;
  const nearIds = [...find].filter((id) => CCJ_LABEL_NEAR.has(id));
  return {
    title: `${a.name}, step ${step.n}: ${step.title}`,
    accent: 'ctx',
    looks, tracts: new Map(), parcels: new Map(), markers: [],
    camera: step.camera,
    focusIds: [...find],
    minRadius: step.radius ?? 45,
    outline: soft,
    warn: step.atRisk.filter((id) => looks.has(id)),
    group: 'ccj',
    step: step.n,
    ...(near ? { labelNear: { at: near, ids: nearIds } } : {}),
  };
}

export function dissectionPlan(s: DissectionState): DissectionPlan {
  // (the entry page draws the default approach's overview, whichever approach was shown before it: the review's MOD-6)
  const a = (s.entry ? undefined : DISSECTION_APPROACH.get(s.approach)) ?? DISSECTION_APPROACH.get(DEFAULT_APPROACH)!;
  const step = s.entry ? undefined : stepOf(a.id, s.step);
  const sd = side(s);
  if (step?.scene === 'ccj' && !s.entry) return ccjPlan(a, step, sd);
  // (the overview draws the approach's last stage; the entry page the default approach's overview)
  const stage: BoneStage = step?.bone ?? a.steps[a.steps.length - 1].bone;
  const base = skullPlan(a.view, s.sel, []);
  const geom = geomOf(a.geom);
  const looks = new Map<string, Look>(base.looks);
  // (the entry page highlights nothing: it names no approach's landmarks)
  const find = s.entry ? [] : findIds(a, step, sd);
  const findSet = new Set(find);
  // the bone: the view's own craniotomy (the skull base module's, right side) is not drawn: the whole bones stand until
  // the first stage; from then on the side's copies of the bones its stages cut, the stages taken drawn removed
  // (see-through) and those to come as bone
  const B = boneOf(a.id, sd);
  const k = rankIn(a, stage);
  const viewParts = geom ? [geom.removed, geom.clinoid, geom.ridge, ...(geom.guides ?? [])].filter((x): x is string => !!x) : [];
  if (geom) {
    for (const id of geom.bones) {
      looks.set(id, 'hidden');
      const w = SB.get(id)?.replaces;
      if (w) looks.set(w, 'primary');
    }
    for (const id of viewParts) looks.set(id, 'hidden');
  }
  // (a stage's piece and its removed twin, and the outline-only pieces: never dimmed nor restyled as the step's own)
  const pieces = B ? B.stages.flatMap((x) => [x.bone, x.removed]).concat(B.outline.map((x) => x.bone)).filter((x): x is string => !!x) : [];
  if (B && k >= 0) {
    for (const id of B.copies) {
      looks.set(id, 'primary');
      const w = SB.get(id)?.replaces;
      if (w) looks.set(w, 'hidden');
    }
    B.stages.forEach((x, i) => {
      if (i <= k) looks.set(x.removed, 'ghost');
      else if (x.bone) looks.set(x.bone, 'primary');
    });
    for (const o of B.outline) looks.set(o.bone, 'primary');
  }
  if (B?.guide) looks.set(B.guide, 'primary');
  const toRemove = toRemoveOf(a, step, sd);
  // the step's landmarks in full, the rest of the view dimmed but present (the bones stay as the specimen's)
  for (const [id, look] of looks) {
    const st = SB.get(id);
    if (!st || look === 'hidden' || st.type === 'bone' || pieces.includes(id)) continue;
    looks.set(id, findSet.has(id) ? 'primary' : 'context');
  }
  for (const id of find) if (SB.has(id) && SB.get(id)!.type !== 'bone' && !pieces.includes(id)) looks.set(id, 'primary');
  if (s.specimen || s.calvarium) for (const [id] of looks) if (BRAIN_KINDS.has(kindOf(SB.get(id)!))) looks.set(id, 'hidden');
  const meshes = find.filter((id) => SB.has(id) && looks.get(id) !== 'hidden');
  const lms = find.filter((id) => LM.has(id));
  if (s.sel && LM.has(s.sel) && !lms.includes(s.sel)) lms.push(s.sel);
  // (framed on what the step draws in full; a step of bone and points only, on the approach's own region, as the side
  // shown has it: its own piece of bone, not the skull base module's right-side one, the review's MOD-3)
  const soft = meshes.filter((id) => SB.get(id)!.type !== 'bone');
  const focusIds = soft.length ? meshes : idsOnSide(a.frame, sd, a, step);
  const centre = centreOf(focusIds.length ? focusIds : lms, sd);
  return {
    ...base,
    title: s.entry ? 'Skull base dissection: the approaches' : step ? `${a.name}, step ${step.n}: ${step.title}` : `${a.name}: overview`,
    looks,
    markers: lms.map((id) => ({ targetId: id, primary: true })),
    // (with the calvarium removed the view's own camera is the one above the open vault)
    camera: s.calvarium && !s.entry ? 'aim' : step?.camera ?? a.steps[0].camera,
    focusIds,
    minRadius: step?.radius ?? (!step || step.bone === 'before' ? 80 : 45),
    // (outlined and seen through bone; a selection takes their place while it is shown: the step's structures, and the
    // pieces of bone a step names, removed or outline-only)
    outline: meshes.filter((id) => (!pieces.includes(id) && SB.get(id)?.type !== 'bone') || pieces.includes(id)),
    warn: (step?.atRisk ?? []).filter((id) => looks.get(id) && looks.get(id) !== 'hidden'),
    // (the legend's eye on its row turns the outline off, not the bone: TO_REMOVE_OUTLINE)
    ...(toRemove.length && !s.hidden.includes(TO_REMOVE_OUTLINE) ? { toRemove } : {}),
    ...(toRemove.length ? { toRemoveRow: toRemove } : {}),
    ...(toRemove.length && B ? reachOf(a, sd) : {}),
    // (the table display only: a large desktop window is as wide, and its read-through frames as before, the verifiers'
    // R1 on batch 1)
    ...(step?.wideRadius !== undefined && s.table ? { wideRadius: step.wideRadius } : {}),
    // ("from inside" for the prone approaches, "from above" for the supine ones: the vault is open)
    ...(centre ? { aim: a.station === 'prone' ? insideAim(centre, sd) : aboveAim(centre, sd) } : {}),
    group: SB_GROUP.has(a.view) ? a.view : base.group,
    step: step?.n ?? 0,
  };
}

/** The skull base model's catalogue with this module's bone and points and the craniocervical model's structures added
 * (a step draws the skull base model or the craniocervical one). */
const catalog = (() => {
  const c = makeCatalog([...skullScene.catalog.structures, ...DX_STRUCTURES, ...CCJ_STRUCTURES], skullScene.catalog.volumes, [], skullScene.catalog.landmarks);
  const markers = new Map(skullScene.catalog.markers);
  for (const l of DX_LANDMARKS) {
    markers.set(l.id, {
      id: l.id, label: l.name, structureId: SB_MANIFEST.structures.find((x) => x.name === l.bone && !x.approach)?.id ?? '',
      mni: { left: l.ras, right: l.ras }, sides: [l.side === 'L' ? 'L' : 'R'],
    });
  }
  return { ...c, markers };
})();

export const dissectionScene: SceneSource<DissectionState, DissectionPlan> = {
  catalog,
  plan: dissectionPlan,
  // (the table display changes the plan only on a step framed otherwise on a wide stage there: Step.wideRadius)
  planKey: (s) => `${s.entry ? 'entry' : s.approach}|${s.step}|${side(s)}|${s.calvarium ? 'calvarium' : s.specimen ? 'specimen' : 'brain'}|${s.sel}|${s.hidden.includes(TO_REMOVE_OUTLINE) ? 'no-outline' : ''}|${s.table && !s.entry && stepOf(s.approach, s.step)?.wideRadius !== undefined ? 'table' : ''}`,
};
