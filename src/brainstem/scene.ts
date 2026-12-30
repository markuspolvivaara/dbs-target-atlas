import type { Look } from '../viewer/materials';
import { makeCatalog, type SceneSource, type ScenePlan, type TractRole } from '../viewer/scene';
import { BS_GROUP } from './groups';
import { ALL, BS, kindOf, ofKind, OWN_TRACTS, VOLUMES } from './index';
import type { BsState } from './state';
import { syndromeOf } from './syndromes';

export interface BsPlan extends ScenePlan { group: string }

const SURFACE = ofKind('surface');
/** whether a structure lies inside the brainstem, where a solid surface hides it: a nucleus, or one of the section's own tracts */
export const liesInside = (id: string): boolean => ['cnNucleus', 'aan'].includes(kindOf(id)) || OWN_TRACTS.includes(id);
/** a syndrome's lesion, over the tracts it cuts, and the tracts it spares (the context look and the viewer's faint tracts,
 * 0.35 and 0.22, left the lesion lost among the lines, and dense spared tracts as bright as those cut) */
const LESION_OPACITY = 0.5, SPARED_OPACITY = 0.06;
const SURFACE_LOOK = { solid: 'primary', shell: 'shell', ghost: 'ghost' } as const;

/** `side`: the side of a syndrome's lesion (nothing else depends on it). */
export function bsPlan(grpId: string, sel: string | null, side: 'L' | 'R' = 'L'): BsPlan {
  const g = BS_GROUP.get(grpId) ?? BS_GROUP.get('overview')!;
  const looks = new Map<string, Look>();
  const tracts = new Map<string, TractRole>();
  const role = (id: string, r: 'key' | 'context') => {
    if (BS.get(id)?.type === 'tract') tracts.set(id, r === 'key' ? 'key' : 'border');
    else looks.set(id, r === 'key' ? 'primary' : 'context');
  };
  for (const id of SURFACE) looks.set(id, SURFACE_LOOK[g.surface]);
  g.context.forEach((id) => role(id, 'context'));
  g.key.forEach((id) => role(id, 'key'));
  // a syndrome: its lesion see-through and outlined over what it cuts, and all that is drawn for it on its side only
  const syn = syndromeOf(g.id);
  if (syn) looks.set(syn.lesion, 'context');
  const lesion = syn ? { outline: [syn.lesion], veil: new Map([[syn.lesion, LESION_OPACITY]]), borderOpacity: SPARED_OPACITY } : {};
  const onlySide = syn && !syn.midline ? new Map([...g.key, ...g.context].map((id) => [id, side])) : undefined;
  // the fourth ventricle would cover its own floor in the floor view
  if (g.region === 'floor') looks.set('bs_fourth_ventricle', 'hidden');
  const st = sel ? BS.get(sel) : undefined;
  if (st) {
    role(st.id, 'key');
    // an entry zone sits on the surface: make the surface solid when one is selected from another view
    if (kindOf(st.id) === 'sez' && g.surface !== 'solid') for (const id of SURFACE) looks.set(id, 'primary');
    // and one that lies inside it, selected in a view of the solid surface, is seen through the surface
    if (liesInside(st.id) && g.surface === 'solid') for (const id of SURFACE) looks.set(id, 'shell');
  }
  // one of the section's own tracts lies partly outside the fitted surface (its card says how far): under a solid
  // surface only those parts would show, as stray lines on it, so it is drawn only where the surface is seen through
  if (looks.get(SURFACE[0]!) === 'primary') for (const id of OWN_TRACTS) tracts.delete(id);
  return {
    title: g.name, accent: 'bsSez', looks, tracts, parcels: new Map(), markers: [],
    camera: g.camera, focusIds: g.kind === 'zones' ? g.key : syn ? [syn.lesion] : SURFACE,
    minRadius: g.radius, labelTracts: true, group: g.id, ...lesion, ...(onlySide ? { onlySide } : {}),
  };
}

export const bsScene: SceneSource<BsState, BsPlan> = {
  catalog: makeCatalog(ALL, VOLUMES, []),
  plan: (s) => bsPlan(s.grp, s.sel, s.lesionSide),
  planKey: (s) => `${s.grp}|${s.sel}|${s.lesionSide}`,
};
