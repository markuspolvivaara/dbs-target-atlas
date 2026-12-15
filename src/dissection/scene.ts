import type { V3 } from '../state';
import type { Look } from '../viewer/materials';
import type { SceneSource } from '../viewer/scene';
import { geomOf, kindOf, LM, SB } from '../skullbase';
import { FLOOR_CUT_MM, SB_GROUP } from '../skullbase/groups';
import { skullPlan, skullScene, type SkullPlan } from '../skullbase/scene';
import { DEFAULT_APPROACH, DISSECTION_APPROACH, stepOf } from './index';
import type { DissectionState } from './state';
import { BONE_STAGES, type Approach, type BoneStage, type Step } from './types';

/**
 * The dissection page's 3D view, planned from a step's data on the skull base model (v3): the approach's own view in
 * the skull base module (skullPlan), then
 * - the step's landmarks highlighted (drawn in full, outlined and shown through what covers them, labelled by the page),
 *   everything else of the view dimmed but present (the 'context' look);
 * - the structures at risk in the one warning style (ScenePlan.warn);
 * - the bone, in the stages the model ships pieces for (types.ts BoneStage): before the step that removes it the skull is
 *   whole; from that step on the shipped craniotomy piece is drawn see-through as in the skull base module, and, for the
 *   clinoidectomy, from its step the anterior clinoid process's piece too; before the step that takes the next stage,
 *   that piece is outlined in the "to be removed" colour (ScenePlan.toRemove); on the left, where no craniotomy is cut,
 *   the skull is whole at every step;
 * - the specimen display: the brain, brainstem and cerebellum hidden, the vault opened with the skull base module's
 *   horizontal cut (FLOOR_CUT_MM, its "cut away above the cranial floor");
 * - the calvarium removed (the supine approaches): the same, with the camera above, looking down into the fossa of the
 *   side shown (aboveAim) as the view's own camera.
 */

export interface DissectionPlan extends SkullPlan { step: number }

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

/** A find item's ids that this side shows: a landmark point of the other side is not, nor a craniotomy's piece (its
 * bone removed, its clinoid or ridge) on the side where none is cut. */
export function idsOnSide(ids: readonly string[], sd: 'L' | 'R', a: Approach): string[] {
  return ids.filter((id) => {
    const lm = LM.get(id);
    if (lm) return lm.side === sd || lm.side === 'M';
    const st = SB.get(id);
    if (st?.approach) return sd === a.cutSide;
    return !!st;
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
  const items = step ? step.find : a.steps.flatMap((x) => x.find);
  return [...new Set(items.flatMap((f) => idsOnSide(f.ids, sd, a)))];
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

const rank = (b: BoneStage) => BONE_STAGES.indexOf(b);

/** The step that takes the next stage of bone after this one (none from the approach's last stage on). */
export function nextStageStep(a: Approach, step: Step): Step | undefined {
  return a.steps.find((x) => x.n > step.n && rank(x.bone) > rank(step.bone));
}

/** The piece of bone a stage takes, on the skull base model (none where the model has no piece for it). */
function pieceOf(a: Approach, stage: BoneStage): string | undefined {
  const geom = geomOf(a.geom);
  return stage === 'removed' ? geom?.removed : stage === 'clinoid' ? geom?.clinoid : undefined;
}

/**
 * The next stage of bone at a step, drawn "to be removed": before the step that takes it, on the side the craniotomy is
 * cut on (none on the overview, from the approach's last stage on, or on the other side). The retrosigmoid approach:
 * steps 1 to 3 show the opening that step 4 takes; the clinoidectomy: steps 1 to 4 the clinoid that step 5 takes.
 */
export function toRemoveOf(a: Approach, step: Step | undefined, sd: 'L' | 'R'): string[] {
  if (!step || sd !== a.cutSide) return [];
  const next = nextStageStep(a, step);
  const piece = next && pieceOf(a, next.bone);
  return piece ? [piece] : [];
}

export function dissectionPlan(s: DissectionState): DissectionPlan {
  const a = DISSECTION_APPROACH.get(s.approach) ?? DISSECTION_APPROACH.get(DEFAULT_APPROACH)!;
  const step = stepOf(a.id, s.step);
  const sd = side(s);
  // (the overview draws the approach's last stage; the entry page the default approach's overview)
  const stage: BoneStage = step?.bone ?? a.steps[a.steps.length - 1].bone;
  const base = skullPlan(a.view, s.sel, [], stage === 'clinoid' && sd === a.cutSide);
  const geom = geomOf(a.geom);
  const looks = new Map<string, Look>(base.looks);
  // (the entry page highlights nothing: it names no approach's landmarks)
  const find = s.entry ? [] : findIds(a, step, sd);
  const findSet = new Set(find);
  // the bone: whole before the craniotomy (the piece it takes outlined "to be removed") and on the side without one;
  // from the craniotomy on, as the skull base module's view draws it (cut bones, the piece removed see-through)
  const whole = stage === 'before' || sd !== a.cutSide;
  const pieces = geom ? [geom.removed, ...(geom.clinoid ? [geom.clinoid] : []), ...(geom.ridge ? [geom.ridge] : [])] : [];
  if (whole && geom) {
    for (const id of geom.bones) {
      looks.set(id, 'hidden');
      const w = SB.get(id)?.replaces;
      if (w) looks.set(w, 'primary');
    }
    for (const id of pieces) looks.set(id, 'hidden');
  }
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
  // (framed on what the step draws in full; a step of bone and points only, on the approach's own region)
  const soft = meshes.filter((id) => SB.get(id)!.type !== 'bone');
  const focusIds = soft.length ? meshes : a.frame;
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
    // (outlined and seen through bone; a selection takes their place while it is shown)
    outline: meshes.filter((id) => !pieces.includes(id) && SB.get(id)?.type !== 'bone'),
    warn: (step?.atRisk ?? []).filter((id) => looks.get(id) && looks.get(id) !== 'hidden'),
    ...(toRemove.length ? { toRemove } : {}),
    // ("from inside" for the prone approaches, "from above" for the supine ones: the vault is open)
    ...(centre ? { aim: a.station === 'prone' ? insideAim(centre, sd) : aboveAim(centre, sd) } : {}),
    group: SB_GROUP.has(a.view) ? a.view : base.group,
    step: step?.n ?? 0,
  };
}

export const dissectionScene: SceneSource<DissectionState, DissectionPlan> = {
  catalog: skullScene.catalog,
  plan: dissectionPlan,
  planKey: (s) => `${s.entry ? 'entry' : s.approach}|${s.step}|${side(s)}|${s.calvarium ? 'calvarium' : s.specimen ? 'specimen' : 'brain'}|${s.sel}`,
};

/** The four landmark points of the angle between the greater petrosal nerve and the internal acoustic meatus, on one
 * side: the nerve's line from the geniculate ganglion to foramen lacerum (the nerve is drawn from the one towards the
 * other), the meatus's from its fundus to its opening. */
export function gspnMeatusPoints(sd: 'L' | 'R'): { ganglion: string; lacerum: string; fundus: string; opening: string } {
  const x = sd === 'L' ? 'l' : 'r';
  return { ganglion: `lm_geniculate_ganglion_${x}`, lacerum: `lm_foramen_lacerum_${x}`, fundus: `lm_fundus_of_internal_acoustic_meatus_${x}`, opening: `lm_internal_acoustic_meatus_${x}` };
}

/**
 * The angle between the greater petrosal nerve and the internal acoustic meatus on this model, in whole degrees, seen
 * from above: both lines projected onto the horizontal plane of the model's frame (the axial plane, constant z), the
 * nerve's from the geniculate ganglion to foramen lacerum and the meatus's from its fundus to its opening, each between
 * the model's landmark points (gspnMeatusPoints); the angle between the two projected directions. (Nguyen HD 2026
 * measured its angles in the horizontal plane too, parallel to the middle fossa floor.) Null where a point is missing.
 */
export function gspnMeatusAngle(sd: 'L' | 'R'): number | null {
  const p = gspnMeatusPoints(sd);
  const at = (id: string) => LM.get(id)?.ras;
  const [g, l, f, o] = [at(p.ganglion), at(p.lacerum), at(p.fundus), at(p.opening)];
  if (!g || !l || !f || !o) return null;
  const u = [0, 1].map((i) => l[i] - g[i]), v = [0, 1].map((i) => o[i] - f[i]);
  const dot = u[0] * v[0] + u[1] * v[1];
  const c = dot / (Math.hypot(...u) * Math.hypot(...v));
  return Math.round((Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI);
}

/** The cadaver series the angle is set against: Nguyen HD 2026, Table 4, "GSPN–IAC angle": 42 sides, in the horizontal
 * plane; mean ± SD, range (src: .claude/dissection-module/refs/texts/nguyen2026.txt, line 69). */
export const GSPN_IAC_SERIES = { ref: 'nguyenhd2026', table: 'Table 4', mean: 61.37, sd: 10.75, min: 42.44, max: 95.18, sides: 42 } as const;
