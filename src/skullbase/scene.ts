import type { Look } from '../viewer/materials';
import { makeCatalog, type MarkerDef, type SceneSource, type ScenePlan, type TractRole } from '../viewer/scene';
import { DEFAULT_GROUP, ownedElsewhere, SB_GROUP, viewGroup, type SbGroup } from './groups';
import { isApproachPart, kindOf, LANDMARKS, SB, SB_MANIFEST, type Kind } from './index';
import { NEEDLE_ID, NEEDLE_NAME } from './trigeminal';
import type { SkullState } from './state';

export interface SkullPlan extends ScenePlan { group: string }

// (the root entry zone is seen from 3 cm in the decompression view: a smaller point, so that it does not hide the root)
const SMALL = new Set(['Root entry zone of the trigeminal nerve']);
const markers: MarkerDef[] = LANDMARKS.map((l) => ({
  id: l.id, label: l.name, structureId: SB_MANIFEST.structures.find((s) => s.name === l.bone && !isApproachPart(s))?.id ?? '',
  mni: { left: l.ras, right: l.ras }, sides: [l.side === 'L' ? 'L' : 'R'], ...(SMALL.has(l.name) ? { radius: 0.35 } : {}),
}));

/** clinoidectomy: the view's anterior clinoidectomy switch is on (its clinoid process drawn as bone removed); ridgeDrilled: its
 * sphenoid ridge drilled (the drilled bone drawn as bone removed; off, as bone) */
export function skullPlan(grpId: string, sel: string | null, also: readonly string[] = [], clinoidectomy = false, ridgeDrilled = true): SkullPlan {
  const g = viewGroup(SB_GROUP.has(grpId) ? grpId : DEFAULT_GROUP, also);
  const looks = new Map<string, Look>();
  const tracts = new Map<string, TractRole>();
  const inGroup = new Set(g.structures);
  const ghost = new Set(g.ghost ?? []), shell = new Set(g.shell ?? []);
  // a surgical view: its cut bones stand in for the whole ones, the bone removed is see-through; elsewhere both are hidden
  const replaced = new Set(g.structures.map((id) => SB.get(id)?.replaces).filter((x): x is string => !!x));
  for (const s of SB_MANIFEST.structures) {
    if (isApproachPart(s)) looks.set(s.id, !inGroup.has(s.id) ? 'hidden' : s.clinoid && clinoidectomy ? 'ghost' : s.ridge ? (ridgeDrilled ? 'ghost' : 'primary') : s.type === 'bone' || s.category === 'guide' ? 'primary' : 'ghost');
    else if (replaced.has(s.id)) looks.set(s.id, 'hidden');
    else if (s.type === 'bone') looks.set(s.id, inGroup.has(s.id) ? (g.kind === 'system' ? 'context' : 'primary') : g.kind === 'bone' ? 'ghost' : (g.boneLook ?? 'context'));
    else if (s.type === 'soft') looks.set(s.id, inGroup.has(s.id) ? (shell.has(s.id) || ghost.has(s.id) ? 'context' : 'primary') : 'hidden');
    else if (s.type === 'tube') looks.set(s.id, inGroup.has(s.id) ? 'primary' : 'hidden');
  }
  const lmSel = sel && sel.startsWith('lm_') ? sel : null;
  const lmIds = new Set(g.landmarks);
  if (lmSel) lmIds.add(lmSel);
  const st = sel ? SB.get(sel) : undefined;
  // (a view's own items do not show outside it through a selection: groups.ts ownedElsewhere; decodeSkull maps a link's)
  if (st && !ownedElsewhere(st.id, g) && !replaced.has(st.id)) looks.set(st.id, 'primary');
  // a cranial nerve's own trunk ('Trigeminal nerve (V)'): all of that nerve lights up (its divisions and branches)
  if (st?.cranialNerve && /\([IVX]+\)$/.test(st.name)) {
    // (not a tumour view's moved copy outside its view, nor the part a copy stands in for)
    for (const x of SB_MANIFEST.structures) if (x.cranialNerve === st.cranialNerve && !ownedElsewhere(x.id, g) && !replaced.has(x.id)) looks.set(x.id, 'primary');
  }
  // a tumour view: the untouched left half of each part whose moved copy holds the right half only
  const onlySide = new Map<string, 'L' | 'R'>();
  // (the two halves are one structure to the reader: selecting either lights both)
  const together = new Map<string, string[]>();
  for (const [part, copy] of g.keepLeft ?? []) {
    const look = looks.get(copy);
    if (!look || look === 'hidden') continue;
    looks.set(part, look);
    onlySide.set(part, 'L');
    together.set(copy, [part]).set(part, [copy]);
  }
  return {
    title: g.name, accent: 'ctx', looks, tracts, parcels: new Map(), onlySide, together,
    markers: [...lmIds].map((id) => ({ targetId: id, primary: true })),
    camera: g.camera,
    focusIds: g.focusIds ?? (g.focus ? [] : g.structures.filter((id) => SB.get(id)?.type === 'bone')),
    minRadius: g.radius, group: g.id,
    // camera 'aim': where the view's camera opens (the trigeminal neuralgia views'); the needle, drawn by the page
    ...(g.aim ? { aim: g.aim } : {}),
    ...(g.needle ? { drawn: [{ id: NEEDLE_ID, name: NEEDLE_NAME }] } : {}),
  };
}

/** A row of the legend (a kind of structure, as drawn): `listed`, the structures it counts and opens onto, one each; `ids`,
 * all it draws, which its eye shows and hides. */
export interface LegendRow { kind: Kind; listed: string[]; ids: string[] }

/** The ids with each of a tumour view's parts and its moved copy as one structure (SbGroup.keepLeft: the copy holds the
 * right half, the part's own left half is drawn beside it): the copy, in the part's place. */
export function oneEach(ids: readonly string[], g: SbGroup | undefined): string[] {
  const copyOf = new Map(g?.keepLeft ?? []);
  const has = new Set(ids);
  return [...new Set(ids.map((id) => (copyOf.has(id) && has.has(copyOf.get(id)!) ? copyOf.get(id)! : id)))];
}

/** The ids with the part each moved copy among them stands for (its left half drawn beside the copy): what an eye shows
 * and hides for them. */
export function withParts(ids: readonly string[], g: SbGroup | undefined): string[] {
  const partOf = new Map((g?.keepLeft ?? []).map(([part, copy]) => [copy, part]));
  return [...new Set(ids.flatMap((id) => (partOf.has(id) ? [id, partOf.get(id)!] : [id])))];
}

/** The legend's rows of vessels, nerves and soft tissue for a plan of the view g, in the order they are first drawn: what
 * is drawn in full colour, a surgical view's parts drawn see-through, and the view's sinus and its walls round what they
 * hold. Each row counts a part and its moved copy once (the legend said "(14)" for Koos IV's seven structures of the
 * cerebellum and brainstem until 8 December 2026). */
export function legendRows(p: Pick<ScenePlan, 'looks'>, g: SbGroup | undefined): LegendRow[] {
  const kinds = new Map<Kind, string[]>();
  for (const [id, l] of p.looks) {
    const s = SB.get(id);
    if (!s || !['soft', 'tube'].includes(s.type)) continue;
    if (!(l === 'primary' || (l === 'ghost' && s.approach) || (l === 'context' && (g?.ghost?.includes(id) || g?.shell?.includes(id))))) continue;
    kinds.set(kindOf(s), [...(kinds.get(kindOf(s)) ?? []), id]);
  }
  return [...kinds].map(([kind, ids]) => ({ kind, listed: oneEach(ids, g), ids }));
}

export const skullScene: SceneSource<SkullState, SkullPlan> = {
  catalog: makeCatalog(SB_MANIFEST.structures, {}, markers),
  // (a switch's link holds it only when it differs from the view's default: a view that has the ridge switch opens with
  // it on, so a state without it on has the ridge intact)
  plan: (s) => skullPlan(s.grp, s.sel, s.also, (s.morphs.clinoid ?? 0) >= 0.5, (s.morphs.ridge ?? 0) >= 0.5),
  planKey: (s) => `${s.grp}|${s.also.join(',')}|${s.sel}|${(s.morphs.clinoid ?? 0) >= 0.5 ? 'clinoidectomy' : ''}|${(s.morphs.ridge ?? 0) >= 0.5 ? 'drilled' : 'intact'}`,
};
