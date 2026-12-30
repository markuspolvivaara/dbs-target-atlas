import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lastSentence } from '../../src/ui/shell';

/** The notices the pages pass to the frame, read from their entry scripts (which start a page when imported, so their
 * texts cannot be imported here), and the frame's own for a section that passes none. */
function shippedNotices(): { where: string; text: string }[] {
  const src = new URL('../../src/', import.meta.url);
  const out: { where: string; text: string }[] = [];
  const mains = readdirSync(src).filter((f) => /-main\.ts$/.test(f));
  for (const f of mains) {
    const code = readFileSync(new URL(f, src), 'utf8');
    // (the value of `disclaimer:` up to the next property: one text, or one for each model)
    const m = /\n {2}disclaimer:([\s\S]*?)\n {2}[a-zA-Z]+:/.exec(code);
    if (!m) continue;
    for (const lit of m[1].matchAll(/'((?:[^'\\\n]|\\.){20,})'/g)) out.push({ where: f, text: lit[1] });
  }
  const shell = readFileSync(new URL('ui/shell.ts', src), 'utf8');
  const own = /export function disclaimerNote\(text = '([^']+)'\)/.exec(shell);
  if (own) out.push({ where: 'ui/shell.ts', text: own[1] });
  return out;
}

// On a phone the notice is folded to "Teaching tool." and its own last sentence (the audit's UI-27): that sentence has
// to be the one that says what the site is not for, in each section's own words
describe('the notice folded on a phone', () => {
  it('keeps each section’s last sentence, word for word', () => {
    expect(lastSentence('Atlas-based (MNI 2009b) group anatomy; individual anatomy varies. Not for surgical planning.')).toBe('Not for surgical planning.');
    expect(lastSentence('One adult’s CT with another person’s ear (a cadaver specimen) registered into it, the face and brow from a generic model: positions are approximate, to a millimetre or two where the scan shows them. Individual anatomy varies. Not for surgical planning.'))
      .toBe('Not for surgical planning.');
    expect(lastSentence('One adult CT (VerSe); anatomy, pedicle sizes and vessel positions vary between people and with deformity. Illustrative, not for surgical planning.'))
      .toBe('Illustrative, not for surgical planning.');
    expect(lastSentence('One adult’s normal CT angiogram: the vessels are this patient’s; every aneurysm, malformation and fistula is drawn onto them by rule, and the angiogram’s timing is a drawing. For teaching, not for diagnosis or planning.'))
      .toBe('For teaching, not for diagnosis or planning.');
    // (a decimal or a version number is not the end of a sentence)
    expect(lastSentence('Positions are within 0.5 mm. Not for surgical planning.')).toBe('Not for surgical planning.');
    expect(lastSentence('One sentence only.')).toBe('One sentence only.');
  });

  // the review of 2026-11-30, R1-10: the test above runs on copies of four of the texts; a text changed in its section
  // would not be seen
  it('every notice a page ships folds to a last sentence that says what the site is not for', () => {
    const notices = shippedNotices();
    // five sections with one text, the skull base with one for each of its three models, the skull base dissection's
    // page, and the frame's own
    expect(notices.map((n) => n.where).sort()).toEqual(['brainstem-main.ts', 'cortex-main.ts', 'dissection-main.ts', 'skullbase-main.ts', 'skullbase-main.ts', 'skullbase-main.ts',
      'spine-main.ts', 'ui/shell.ts', 'vascular-main.ts', 'ventricles-main.ts']);
    expect(new Set(notices.map((n) => n.text)).size).toBe(notices.length);
    for (const { where, text } of notices) {
      const last = lastSentence(text);
      expect(last, where).toMatch(/^[A-Z]/);
      expect(last, where).toMatch(/\bnot for (surgical planning|diagnosis or planning)\.$/i);
      // word for word the text's own ending, and shorter than the text: there is something to fold
      expect(text.endsWith(last), where).toBe(true);
      expect(last.length, where).toBeLessThan(text.length - 20);
      expect(last, where).not.toMatch(/^\d/);
    }
  });
});
