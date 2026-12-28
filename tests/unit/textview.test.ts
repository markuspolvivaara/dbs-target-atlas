import { describe, expect, it } from 'vitest';
import { firstSentence, TEXT_COMPLETE, TEXT_LOADING, textGroups, textViewNote, type LegendGroup } from '../../src/ui/textview';
import type { Catalog, ScenePlan } from '../../src/viewer/scene';
import type { Look } from '../../src/viewer/materials';
import { cortexScene } from '../../src/cortex/scene';
import { defaultCortexState } from '../../src/cortex/state';
import { skullScene } from '../../src/skullbase/scene';
import { defaultSkullState } from '../../src/skullbase/state';
import { spineScene } from '../../src/spine/scene';
import { defaultSpineState } from '../../src/spine/state';
import { defaultState } from '../../src/state';
import { tractsScene } from '../../src/tracts/scene';
import { defaultTractsState } from '../../src/tracts/state';
import { dbsScene } from '../../src/viewer/selection';

const plan = (looks: [string, Look][], extra: Partial<ScenePlan> = {}): ScenePlan => ({
  title: 'A view', accent: 'ctx', looks: new Map(looks), tracts: new Map(), parcels: new Map(), markers: [],
  camera: 'coronal', focusIds: [], ...extra,
} as ScenePlan);
const cat = {
  byId: new Map([['a', 'Alpha'], ['b', 'Beta'], ['c', 'Gamma'], ['t', 'A tract'], ['p', 'A gyrus']].map(([id, name]) => [id, { name } as never])),
  markers: new Map([['m', { label: 'A point' } as never]]),
};

describe('the text version of the 3D view', () => {
  it('groups what the view draws by the part it plays, each once, in the plan’s order', () => {
    const p = plan([['b', 'context'], ['a', 'primary'], ['c', 'alt'], ['x', 'hidden']],
      { tracts: new Map([['t', 'key' as never]]), parcels: new Map([['p', 'key']]), markers: [{ targetId: 'm', primary: true }] });
    const g = textGroups(p, cat, null);
    expect(g.map((x) => [x.title, x.items.map((i) => i.name)])).toEqual([
      ['Highlighted', ['Alpha']], ['Alternatives', ['Gamma']], ['Tracts', ['A tract']], ['Cortical areas', ['A gyrus']],
      ['Marked points', ['A point']], ['Shown for context', ['Beta']],
    ]);
  });
  it('a legend row\u2019s `also` is drawn as one of its listed structures: neither listed again nor left to another group', () => {
    const p = plan([['a', 'primary'], ['b', 'primary'], ['c', 'primary']]);
    const legend: LegendGroup[] = [{ title: 'Row', ids: ['b'], also: ['a', 'b'] }];
    expect(textGroups(p, cat, null, undefined, legend).map((x) => [x.title, x.items.map((i) => i.name)])).toEqual([
      ['Highlighted', ['Gamma']], ['Row', ['Beta']],
    ]);
  });
  it('lists only what is drawn when told what is, and a definition’s first sentence where there is one', () => {
    const p = plan([['a', 'primary'], ['b', 'primary'], ['c', 'ghost']]);
    const g = textGroups(p, cat, new Set(['a', 'c']), (id) => (id === 'a' ? 'The alpha. It is small.' : null));
    expect(g).toEqual([
      { title: 'Highlighted', items: [{ id: 'a', name: 'Alpha', note: 'The alpha.' }] },
      { title: 'Shown for context', items: [{ id: 'c', name: 'Gamma', note: null }] },
    ]);
    // drawn without a part in the plan (a section's whole-cortex shell): for context
    expect(textGroups(plan([['a', 'primary']]), cat, new Set(['a', 'p']))[1]).toEqual({ title: 'Shown for context', items: [{ id: 'p', name: 'A gyrus', note: null }] });
  });
  it('what a section draws by rule (the skull base\u2019s needle) under its own heading, while it is drawn', () => {
    const p = plan([['a', 'primary']], { markers: [{ targetId: 'm', primary: true }], drawn: [{ id: 'tn_needle', name: 'Needle path (drawn by rule)' }] });
    expect(textGroups(p, cat, null).map((x) => [x.title, x.items.map((i) => i.name)])).toEqual([
      ['Highlighted', ['Alpha']], ['Marked points', ['A point']], ['Drawn by rule', ['Needle path (drawn by rule)']],
    ]);
    // hidden (hid=tn_needle): the viewer no longer draws it, so it is not listed
    expect(textGroups(p, cat, new Set(['a', 'm'])).map((x) => x.title)).toEqual(['Highlighted', 'Marked points']);
  });
  it('one line for a name shown twice in a group (a landmark on each side), with how many', () => {
    const two = { byId: cat.byId, markers: new Map([['m1', { label: 'Apex' } as never], ['m2', { label: 'Apex' } as never]]) };
    const g = textGroups(plan([], { markers: [{ targetId: 'm1', primary: true }, { targetId: 'm2', primary: true }] }), two, null);
    expect(g[0].items.map((i) => i.name)).toEqual(['Apex (2)']);
  });
  it('a first sentence: up to its end, not at an abbreviation’s full stop before a small letter, at most 240 characters', () => {
    expect(firstSentence('  The sulcus  lies here. It is deep. ')).toBe('The sulcus lies here.');
    expect(firstSentence('It is c. 5 mm long, e.g. in adults. Then more.')).toBe('It is c. 5 mm long, e.g. in adults.');
    const long = firstSentence(`${'word '.repeat(80)}end.`);
    expect(long.length).toBeLessThanOrEqual(240);
    expect(long.endsWith('…')).toBe(true);
  });

  // the review of 2026-11-30, R1-5: the plan (item 9) asked for the legend's groups; the list was grouped by look alone
  it('grouped as the legend groups it: a legend group takes its structures whatever part they play, the rest go by part', () => {
    const p = plan([['a', 'primary'], ['b', 'context'], ['c', 'primary'], ['x', 'hidden']],
      { tracts: new Map([['t', 'key' as never]]), markers: [{ targetId: 'm', primary: true }] });
    const legend: LegendGroup[] = [{ title: 'Bones', ids: ['c', 'b', 'x', 'not-in-the-view'] }, { title: 'Landmarks', ids: ['m'] }, { title: 'Veins', ids: ['x'] }];
    const drawn = new Set(['a', 'b', 'c', 't', 'm']);
    const g = textGroups(p, cat, drawn, undefined, legend);
    // (what the view highlights one by one, then the legend's groups in its order and its members' order, then the rest;
    // a group with nothing drawn has no heading; nothing is listed twice)
    expect(g.map((x) => [x.title, x.items.map((i) => i.name)])).toEqual([
      ['Highlighted', ['Alpha']], ['Bones', ['Gamma', 'Beta']], ['Landmarks', ['A point']], ['Tracts', ['A tract']],
    ]);
    expect(g.flatMap((x) => x.items.map((i) => i.id)).sort()).toEqual([...drawn].sort());
    // without legend groups (a legend that lists its structures one by one): by part, as before
    expect(textGroups(p, cat, drawn).map((x) => x.title)).toEqual(['Highlighted', 'Tracts', 'Marked points', 'Shown for context']);
    // a legend group named as a part is one heading
    expect(textGroups(p, cat, drawn, undefined, [{ title: 'Tracts', ids: ['a'] }]).map((x) => [x.title, x.items.map((i) => i.name)])[1]).toEqual(['Tracts', ['Alpha', 'A tract']]);
  });

  it('the line under the heading says how the list is grouped; the loading and completed lines are sentences', () => {
    expect(textViewNote(0, true)).toBe('The 3D view draws nothing at the moment.');
    expect(textViewNote(1, false)).toMatch(/^What the 3D view draws now: 1 structure, by the part each plays in the view\. /);
    expect(textViewNote(12, true)).toMatch(/^What the 3D view draws now: 12 structures, grouped as in the legend\. /);
    for (const t of [TEXT_LOADING, TEXT_COMPLETE]) expect(t).toMatch(/^[A-Z].*\.$/);
  });

  // the plan's "done when" (item 9): the list for views of different sections names exactly the structures the view
  // shows. (The review's R1-10: the tests above run on made-up plans only.)
  it('for the opening views of five sections the list names exactly what the plan draws, with and without legend groups', () => {
    // (each section's own planner on its own opening state)
    const cases: [string, Catalog, ScenePlan][] = [
      ['dbs', dbsScene.catalog, dbsScene.plan(defaultState())], ['tracts', tractsScene.catalog, tractsScene.plan(defaultTractsState())],
      ['skull base', skullScene.catalog, skullScene.plan(defaultSkullState())], ['cortex', cortexScene.catalog, cortexScene.plan(defaultCortexState())],
      ['spine', spineScene.catalog, spineScene.plan(defaultSpineState())],
    ];
    for (const [name, c, p] of cases) {
      // what the plan draws, by its own lists (not by textGroups' reading of them)
      const ids = [...new Set([...[...p.looks].filter(([, l]) => l !== 'hidden').map(([id]) => id), ...p.tracts.keys(), ...p.parcels.keys(),
        ...p.markers.map((m) => m.targetId), ...(p.drawn ?? []).map((d) => d.id)])];
      expect(ids.length, name).toBeGreaterThan(3);
      const nameOf = (id: string) => c.byId.get(id)?.name ?? c.markers.get(id)?.label ?? p.drawn?.find((d) => d.id === id)?.name;
      for (const id of ids) expect(nameOf(id), `${name}: ${id} has no name`).toBeTruthy();
      const wanted = ids.map((id) => nameOf(id)!).sort();
      // a legend as the sections draw theirs: a row for each kind of structure the catalogue has, by its type
      const byType = new Map<string, string[]>();
      for (const id of ids) { const t = c.byId.get(id)?.type; if (t) byType.set(t, [...(byType.get(t) ?? []), id]); }
      const legend = [...byType].map(([t, of]) => ({ title: `Type ${t}`, ids: of }));
      for (const lg of [[], legend]) {
        const g = textGroups(p, c, new Set(ids), undefined, lg);
        // every name the right number of times (a name shared by two structures is one line, "Name (2)")
        const listed = g.flatMap((x) => x.items.flatMap((i) => { const m = / \((\d+)\)$/.exec(i.name); return m && !wanted.includes(i.name) ? Array<string>(Number(m[1])).fill(i.name.slice(0, m.index)) : [i.name]; })).sort();
        expect(listed, `${name}${lg.length ? ', legend groups' : ''}`).toEqual(wanted);
        for (const x of g) expect(x.items.length, `${name}: ${x.title} is empty`).toBeGreaterThan(0);
        // each legend group holds exactly its drawn structures
        for (const row of lg) expect(g.find((x) => x.title === row.title)!.items.reduce((a, i) => a + (/ \((\d+)\)$/.test(i.name) && !wanted.includes(i.name) ? Number(/ \((\d+)\)$/.exec(i.name)![1]) : 1), 0), `${name}: ${row.title}`).toBe(row.ids.length);
      }
      // what is not drawn (still loading, or hidden with its eye) is not listed
      const half = new Set(ids.filter((_, i) => i % 2 === 0));
      expect(textGroups(p, c, half).reduce((a, x) => a + x.items.length, 0), name).toBeLessThanOrEqual(half.size);
      expect(textGroups(p, c, half).flatMap((x) => x.items.map((i) => i.id)).every((id) => half.has(id)), name).toBe(true);
    }
  });
});
