import { RETROSIGMOID } from './steps/retrosigmoid';
import type { Approach, Step } from './types';

/** The approaches built so far (milestone 1: the retrosigmoid approach). The prompt's order and stations come with the
 * other three in a later milestone. */
export const DISSECTION_APPROACHES: Approach[] = [RETROSIGMOID];
export const DISSECTION_APPROACH: Map<string, Approach> = new Map(DISSECTION_APPROACHES.map((a) => [a.id, a]));
export const DEFAULT_APPROACH = DISSECTION_APPROACHES[0].id;

/** An approach's step n (1 = the first), or undefined (0: the approach's overview). */
export function stepOf(approach: string, n: number): Step | undefined {
  return DISSECTION_APPROACH.get(approach)?.steps[n - 1];
}

/** Every text a step shows (for the checks on the wording): its sentences, options, question and "Not shown". */
export function stepTexts(s: Step): string[] {
  return [s.title, ...[...s.do, ...s.limits, ...s.ifMissing, ...(s.endpoint ?? []), ...(s.specimenNote ? [s.specimenNote] : [])].map((x) => x.text),
    ...s.options.map((o) => o.text), ...(s.question ? [s.question] : []), ...s.notShown, ...s.find.map((f) => f.label)];
}
