import { CLINOIDECTOMY } from './steps/clinoidectomy';
import { FAR_LATERAL } from './steps/farlateral';
import { KAWASE } from './steps/kawase';
import { RETROSIGMOID } from './steps/retrosigmoid';
import type { Approach, Step } from './types';

/** The four approaches, in the order and at the stations of the owner's prompt: supine, the extradural anterior
 * clinoidectomy and the anterior petrosectomy (Kawase); prone, the retrosigmoid and the far lateral approach. */
export const DISSECTION_APPROACHES: Approach[] = [CLINOIDECTOMY, KAWASE, RETROSIGMOID, FAR_LATERAL];
export const DISSECTION_APPROACH: Map<string, Approach> = new Map(DISSECTION_APPROACHES.map((a) => [a.id, a]));
/** what a link naming no approach the module has opens (the first one built, as links have opened since milestone 1) */
export const DEFAULT_APPROACH = RETROSIGMOID.id;
export const STATIONS = ['supine', 'prone'] as const;

/** An approach's step n (1 = the first), or undefined (0: the approach's overview). */
export function stepOf(approach: string, n: number): Step | undefined {
  return DISSECTION_APPROACH.get(approach)?.steps[n - 1];
}

/** Every text a step shows (for the checks on the wording): its sentences, options, "Not shown" and what its model
 * draws by rule. */
export function stepTexts(s: Step): string[] {
  return [s.title, ...[...s.do, ...s.limits, ...s.ifMissing, ...(s.endpoint ?? []), ...(s.specimenNote ? [s.specimenNote] : [])].map((x) => x.text),
    ...s.options.map((o) => o.text), ...s.notShown, ...s.find.map((f) => f.label),
    ...(s.drawn ?? []).flatMap((d) => [d.name, ...d.course.map((x) => x.text), d.width, ...(d.onModel ?? [])])];
}

/** The sentences an approach's printed page shows with their papers' short labels: each step's do, limits, optional
 * steps and endpoint (src/ui/dissection-atlas.ts, printSummary). */
export function printedSentences(a: Approach): { text: string; refIds: string[] }[] {
  return a.steps.flatMap((st) => [...st.do, ...st.limits, ...st.options, ...(st.endpoint ?? [])]);
}

/** The papers of an approach's printed "Sources" line: every paper a printed sentence names by its short label, the
 * optional steps' too (a short label with no citation beside it could not be looked up on paper: the review's UI-13). */
export function printRefIds(a: Approach): string[] {
  return [...new Set(printedSentences(a).flatMap((x) => x.refIds))];
}
