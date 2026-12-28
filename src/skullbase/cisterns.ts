import { z } from '../zod';
import { SB_MODEL } from './model';

/**
 * The three basal cisterns skull base v3 takes from its CT (pipeline/skullbase_v3_cisterns.py; the report
 * src/data/generated/sbv3-cisterns.json; v1 and v2 have none): suprasellar (chiasmatic), interpeduncular and prepontine,
 * each where this CT reads as fluid, between bone, vessels, nerves and the fitted brain, its borders with the others rules
 * on the model's landmarks. The report holds the rules' numbers, the checks the step ran (fluid on the CT, nothing
 * entered, no overlap, the suprasellar top) and what was measured as running through each. Loaded with the page's own
 * model chunk (data-v3.ts), so v1's and v2's pages do not ship it.
 */
export const CISTERN_IDS = ['suprasellar', 'interpeduncular', 'prepontine'] as const;
export type CisternId = (typeof CISTERN_IDS)[number];
const V3 = z.tuple([z.number(), z.number(), z.number()]);
const Check = z.object({
  volumeMl: z.number().positive(), watertight: z.boolean(), triangles: z.number().int(), fluidShare: z.number(), tissueShare: z.number(),
  medianHU: z.number(), streakShare: z.number(), intoMm: z.record(z.string(), z.number()), vesselsNervesMaxMm: z.number(), outsideZoneMm: z.number(),
  /** how its upper surface is bounded, by share of its upward-facing area (suprasellar and interpeduncular): where the
   * fluid ends on the CT (or meets a vessel or nerve), or the cap at the chiasm's height */
  top: z.object({ upFacingAreaMm2: z.number(), capAreaMm2: z.number(), fluidEdge: z.number(), chiasmHeight: z.number() }).optional(),
}).passthrough();
export const CisternsSchema = z.object({
  rules: z.object({
    R1: z.object({ through: z.array(z.string()), normal: V3 }), R2: z.object({ through: z.array(z.string()), normal: V3 }), R3: z.object({ z: z.number() }),
    suprasellarX: z.tuple([z.number(), z.number()]), interpeduncularX: z.tuple([z.number(), z.number()]), prepontineX: z.tuple([z.number(), z.number()]),
    points: z.record(z.string(), V3),
  }),
  params: z.object({ blurMm: z.number(), fluidHU: z.number(), streakHU: z.number(), runsMinMm: z.number(), ringMm: z.number(), ringN: z.number().int(),
    fluidShareMin: z.number(), tissueShareMax: z.number(), entryTolMm: z.number(), borderTolMm: z.number() }).passthrough(),
  /** the top: the chiasm's height on this CT, and the y in front of which the fluid above it is the column beside the
   * anterior communicating artery */
  top: z.object({ chiasmZ: z.number(), poolBY: z.number() }),
  /** fluid left out, ml: above the cap (in all, and in front of poolBY), and between the carotids' inner walls and the
   * anterior clinoids */
  leftOut: z.object({ aboveCapMl: z.number(), poolBMl: z.number(), besideCarotidsToAnteriorClinoidsMl: z.number() }),
  checks: z.object({ suprasellar: Check, interpeduncular: Check, prepontine: Check,
    overlap: z.record(z.string(), z.object({ depthMm: z.number(), sharedVoxels: z.number().int() })) }),
  /** per structure id: its name and, per cistern, the mm of its centre line measured in it, per side */
  contents: z.record(z.string(), z.object({ name: z.string(), category: z.string(),
    mm: z.record(z.string(), z.object({ L: z.number().optional(), R: z.number().optional() })) })),
  fails: z.array(z.string()),
}).passthrough();
export type Cisterns = z.infer<typeof CisternsSchema>;

const PAGE = SB_MODEL === 'v3' ? await import('./data-v3') : null;
/** The page's model's cisterns (v3 only; null on v1 and v2). */
export const CISTERNS: Cisterns | null = PAGE ? CisternsSchema.parse(PAGE.default.cisterns) : null;
/** the manifest id of each cistern's mesh */
export const CS_ID: Record<CisternId, string> = { suprasellar: 'cs_suprasellar_cistern', interpeduncular: 'cs_interpeduncular_cistern', prepontine: 'cs_prepontine_cistern' };

/** What was measured as running through a cistern: each structure with its length of centre line in it (both sides
 * together), longest first; `runs` from the report's own threshold on, `touches` under it. */
export function measuredIn(c: CisternId, cs: Cisterns | null = CISTERNS): { runs: { name: string; mm: number; L?: number; R?: number }[]; touches: { name: string; mm: number }[] } {
  const all = Object.values(cs?.contents ?? {}).flatMap((x) => {
    const m = x.mm[c];
    if (!m) return [];
    return [{ name: x.name, mm: Math.round(((m.L ?? 0) + (m.R ?? 0)) * 10) / 10, L: m.L, R: m.R }];
  }).sort((a, b) => b.mm - a.mm || a.name.localeCompare(b.name));
  const min = cs?.params.runsMinMm ?? 2;
  return { runs: all.filter((x) => x.mm >= min), touches: all.filter((x) => x.mm < min).map(({ name, mm }) => ({ name, mm })) };
}

/** The report's own checks, re-run on its numbers (what finalize holds the step to): empty when all is well. */
export function crossCheckCisterns(cs: Cisterns | null, structures: { id: string; category?: string; name: string }[]): string[] {
  const errs: string[] = [];
  if (!cs) {
    if (structures.some((s) => s.category === 'cistern')) errs.push(`cisterns: the ${SB_MODEL} model has cisterns but no report`);
    return errs;
  }
  const p = cs.params;
  if (cs.fails.length) errs.push(`cisterns: the step reported failures: ${cs.fails.join('; ')}`);
  for (const c of CISTERN_IDS) {
    const k = cs.checks[c];
    if (!structures.some((s) => s.id === CS_ID[c] && s.category === 'cistern')) errs.push(`cisterns: ${CS_ID[c]} is not in the manifest`);
    if (!k.watertight) errs.push(`cisterns: ${c} is not closed`);
    if (k.fluidShare < p.fluidShareMin) errs.push(`cisterns: ${c} reads as fluid in ${k.fluidShare} of its volume`);
    if (k.tissueShare > p.tissueShareMax) errs.push(`cisterns: ${c} reads as tissue in ${k.tissueShare} of its volume`);
    for (const [what, d] of Object.entries(k.intoMm)) if (d > p.entryTolMm) errs.push(`cisterns: ${c} enters the ${what} by ${d} mm`);
    if (k.vesselsNervesMaxMm > p.entryTolMm) errs.push(`cisterns: ${c} enters a vessel or nerve by ${k.vesselsNervesMaxMm} mm`);
    if (k.outsideZoneMm > p.borderTolMm) errs.push(`cisterns: ${c} lies ${k.outsideZoneMm} mm beyond its borders`);
  }
  for (const [pair, o] of Object.entries(cs.checks.overlap)) if (o.depthMm > p.borderTolMm) errs.push(`cisterns: ${pair} overlap by ${o.depthMm} mm`);
  const t = cs.checks.suprasellar.top;
  if (!t || Math.abs(t.fluidEdge + t.chiasmHeight - 1) > 0.01) errs.push('cisterns: the suprasellar top\'s shares do not add up');
  for (const [id, x] of Object.entries(cs.contents)) if (!structures.some((s) => s.id === id && s.name === x.name)) errs.push(`cisterns: the contents name ${id} (${x.name}), not in the manifest`);
  return errs;
}
