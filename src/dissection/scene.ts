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
 *   horizontal cut (FLOOR_CUT_MM, its "cut away above the cranial floor").
 */

export interface DissectionPlan extends SkullPlan { step: number }

/** the vault's cut in the specimen display: the skull base module's own cut-away above the cranial floor (mm above the
 * hypophysial fossa) */
export const SPECIMEN_CUT_MM = FLOOR_CUT_MM;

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

/** The camera "from above": the vault open, looking down on the step's landmarks from above, a little behind and to
 * the side shown (the supine lab's second view). On the side shown; RAS mm. */
export function aboveAim(focus: V3, sd: 'L' | 'R'): { position: V3; target: V3 } {
  const dir = [0.2 * (sd === 'L' ? -1 : 1), -0.3, 1];
  const n = Math.hypot(...dir), dist = 160;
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
  if (s.specimen) for (const [id] of looks) if (BRAIN_KINDS.has(kindOf(SB.get(id)!))) looks.set(id, 'hidden');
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
    camera: step?.camera ?? a.steps[0].camera,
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
  planKey: (s) => `${s.entry ? 'entry' : s.approach}|${s.step}|${side(s)}|${s.specimen ? 'specimen' : 'brain'}|${s.sel}`,
};

/** The four landmark points of the angle between the greater petrosal nerve and the internal acoustic meatus, on one
 * side: the nerve's line from the geniculate ganglion to foramen lacerum (the nerve is drawn from the one towards the
 * other), the meatus's from its fundus to its opening. */
export function gspnMeatusPoints(sd: 'L' | 'R'): { ganglion: string; lacerum: string; fundus: string; opening: string } {
  const x = sd === 'L' ? 'l' : 'r';
  return { ganglion: `lm_geniculate_ganglion_${x}`, lacerum: `lm_foramen_lacerum_${x}`, fundus: `lm_fundus_of_internal_acoustic_meatus_${x}`, opening: `lm_internal_acoustic_meatus_${x}` };
}

/**
 * The angle between the greater petrosal nerve and the internal acoustic meatus on this model, in whole degrees: the
 * angle in space between the line from the geniculate ganglion to foramen lacerum and the line from the meatus's fundus
 * to its opening, each between the model's landmark points (gspnMeatusPoints). Null where a point is missing.
 */
export function gspnMeatusAngle(sd: 'L' | 'R'): number | null {
  const p = gspnMeatusPoints(sd);
  const at = (id: string) => LM.get(id)?.ras;
  const [g, l, f, o] = [at(p.ganglion), at(p.lacerum), at(p.fundus), at(p.opening)];
  if (!g || !l || !f || !o) return null;
  const u = [0, 1, 2].map((i) => l[i] - g[i]), v = [0, 1, 2].map((i) => o[i] - f[i]);
  const dot = u.reduce((t, x, i) => t + x * v[i], 0);
  const c = dot / (Math.hypot(...u) * Math.hypot(...v));
  return Math.round((Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI);
}
