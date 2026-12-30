import { describe, expect, it } from 'vitest';
import { SECTIONS } from '../../src/brand';
import { CHANGELOG, changeMonths, type ChangeKind } from '../../src/data/changelog';

/**
 * The "What changed" page's entries (src/data/changelog.ts). The entries were drafted from the merged pull requests
 * listed here (number, day merged into main), as `gh pr list --state merged` gave them on 6 December 2026: add a pull
 * request here when an entry names it.
 */
const MERGED = new Map<number, string>([
  [1, '2026-11-12'],
  [5, '2026-11-12'],
  [6, '2026-11-12'],
  [7, '2026-11-15'],
  [9, '2026-11-13'],
  [11, '2026-11-15'],
  [12, '2026-11-15'],
  [13, '2026-11-15'],
  [14, '2026-11-16'],
  [15, '2026-11-16'],
  [16, '2026-11-16'],
  [17, '2026-11-16'],
  [18, '2026-11-16'],
  [19, '2026-11-16'],
  [20, '2026-11-17'],
  [21, '2026-11-17'],
  [22, '2026-11-17'],
  [23, '2026-11-18'],
  [24, '2026-11-18'],
  [25, '2026-11-18'],
  [26, '2026-11-18'],
  [27, '2026-11-18'],
  [28, '2026-11-19'],
  [29, '2026-11-19'],
  [30, '2026-11-21'],
  [31, '2026-11-22'],
  [32, '2026-11-23'],
  [33, '2026-11-23'],
  [34, '2026-11-23'],
  [35, '2026-11-23'],
  [36, '2026-11-23'],
  [37, '2026-11-23'],
  [38, '2026-11-23'],
  [39, '2026-11-24'],
  [40, '2026-11-24'],
  [41, '2026-11-24'],
  [42, '2026-11-24'],
  [43, '2026-11-24'],
  [44, '2026-11-24'],
  [45, '2026-11-24'],
  [46, '2026-11-24'],
  [47, '2026-11-24'],
  [48, '2026-11-24'],
  [49, '2026-11-24'],
  [50, '2026-11-24'],
  [51, '2026-11-24'],
  [52, '2026-11-24'],
  [53, '2026-11-24'],
  [54, '2026-11-24'],
  [55, '2026-11-25'],
  [56, '2026-11-25'],
  [57, '2026-11-25'],
  [58, '2026-11-26'],
  [59, '2026-11-26'],
  [60, '2026-11-28'],
  [61, '2026-12-01'],
  [62, '2026-12-01'],
  [63, '2026-12-01'],
  [64, '2026-12-02'],
  [65, '2026-12-02'],
  [66, '2026-12-06'],
  [67, '2026-12-06'],
  [68, '2026-12-06'],
  [69, '2026-12-06'],
  [70, '2026-12-06'],
  [71, '2026-12-07'],
  [72, '2026-12-07'],
  [73, '2026-12-07'],
  [74, '2026-12-07'],
  [75, '2026-12-07'],
  [76, '2026-12-07'],
  [77, '2026-12-07'],
  [78, '2026-12-07'],
  [79, '2026-12-08'],
  [80, '2026-12-08'],
  [81, '2026-12-08'],
  [83, '2026-12-12'],
  [84, '2026-12-12'],
  [85, '2026-12-12'],
  [86, '2026-12-14'],
  [87, '2026-12-14'],
  [88, '2026-12-14'],
  [89, '2026-12-14'],
  [90, '2026-12-15'],
  [91, '2026-12-15'],
  [92, '2026-12-15'],
  [93, '2026-12-16'],
  [94, '2026-12-16'],
  [95, '2026-12-16'],
  [96, '2026-12-16'],
  [97, '2026-12-17'],
  [98, '2026-12-18'],
  [99, '2026-12-22'],
  [101, '2026-12-25'],
  [102, '2026-12-27'],
  [103, '2026-12-29'],
  [104, '2026-12-29'],
  [105, '2026-12-29'],
  [106, '2026-12-30'],
  [107, '2026-12-30'],
  [108, '2026-12-30'],
  [109, '2026-12-30'],
]);

const KINDS: ChangeKind[] = ['correction', 'addition', 'site'];

describe('the "What changed" entries', () => {
  it('each has a date, a section, a kind, one or two sentences and its pull requests', () => {
    const ids = new Set<string>(['site', ...SECTIONS.map((s) => s.id)]);
    for (const e of CHANGELOG) {
      expect(e.date, e.text).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(ids.has(e.section), e.text).toBe(true);
      expect(KINDS).toContain(e.kind);
      expect(e.prs.length, e.text).toBeGreaterThan(0);
      // a sentence ends at a full stop followed by a space or the end (decimals such as 0.87 do not count)
      const sentences = e.text.split(/(?<=[.!?])\s+(?=[A-Z“‘(])/).length;
      expect(sentences, e.text).toBeLessThanOrEqual(2);
      expect(e.text.length, e.text).toBeLessThan(500);
    }
  });

  it('every pull request an entry names was merged, and the entry is dated the day its last one was', () => {
    for (const e of CHANGELOG) {
      for (const n of e.prs) expect(MERGED.has(n), `pull request ${n}`).toBe(true);
      expect(e.date, e.text).toBe(e.prs.map((n) => MERGED.get(n)!).sort().at(-1));
    }
  });

  it('every merged pull request is in some entry', () => {
    const named = new Set(CHANGELOG.flatMap((e) => e.prs));
    expect([...MERGED.keys()].filter((n) => !named.has(n))).toEqual([]);
  });

  it('newest month first; in a month corrections, then additions, then the site, each newest first', () => {
    const months = CHANGELOG.map((e) => e.date.slice(0, 7));
    expect(months).toEqual([...months].sort().reverse());
    for (const m of changeMonths(CHANGELOG)) {
      const kinds = m.entries.map((e) => KINDS.indexOf(e.kind));
      expect(kinds, m.label).toEqual([...kinds].sort((a, b) => a - b));
      for (const k of KINDS) {
        const dates = m.entries.filter((e) => e.kind === k).map((e) => e.date);
        expect(dates, `${m.label} ${k}`).toEqual([...dates].sort().reverse());
      }
    }
  });

  it('is grouped by month with English month names', () => {
    const months = changeMonths(CHANGELOG);
    expect(months.map((m) => m.label)).toEqual(['December 2026', 'November 2026']);
    expect(months.reduce((n, m) => n + m.entries.length, 0)).toBe(CHANGELOG.length);
  });
});
