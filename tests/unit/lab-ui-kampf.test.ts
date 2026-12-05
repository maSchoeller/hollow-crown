/** Balancing lab, view "Kampf": picker and battle logic on real cells (trimmed from the 2026-12-05 overview run), reading helpers of a record, the view root. */
import type { ComponentChild, VNode } from 'preact';
import { describe, expect, it } from 'vitest';
import fixture from '../fixtures/lab-ui/kampf-cells.json';
import type { LabMeta } from '../../src/lab/balanceApi';
import type { BattleRecord, ExperimentResult, Frame } from '../../src/lab/balanceTypes';
import {
  battleCells,
  battleFacts,
  battleOptionText,
  battleRows,
  completeSelection,
  defaultSeed,
  defeatLine,
  findBattleCell,
  lostSummary,
  outcomeSentence,
  partRows,
  pickerOptions,
  plainReason,
  reasonOf,
  seedAfterChange,
  signed,
  unitBadge,
  unitFacts,
} from '../../src/devtools/lab/model/kampf';
import { arrowLine, hpFraction, terrainLook, tileCentre, TILE, MARGIN } from '../../src/devtools/lab/model/kampfBoard';
import { fallMarkers, frameFromRoute, labelEvery, logRows, roundStarts, scrubPercent, stepFrame, unitState } from '../../src/devtools/lab/model/kampfReading';
import { applyPatch, buildRoute, parseRoute } from '../../src/devtools/lab/model/route';
import { axesOf } from '../../src/devtools/lab/pivot';
import type { ViewProps } from '../../src/devtools/lab/shell/contract';
import { InspectorSlot, ToolbarSlot } from '../../src/devtools/lab/shell/slots';
import { BattleScreen } from '../../src/devtools/lab/views/kampf/BattleScreen';
import { Kampf } from '../../src/devtools/lab/views/kampf/Kampf';

const exp = fixture as unknown as ExperimentResult;
const meta = {
  nodes: [
    { id: 'm1_2', name: 'Der Pass' },
    { id: 'm1_3', name: 'Die Brücke' },
  ],
  profiles: [
    { id: 'average', label: 'Durchschnitt' },
    { id: 'novice', label: 'Anfänger' },
  ],
  referenceProfile: 'average',
} as unknown as LabMeta;

describe('picking a battle on real cells', () => {
  it('offers the cells of the first army that were reached', () => {
    expect(battleCells(exp)).toHaveLength(4);
    const o = pickerOptions(exp, meta, { mission: 'm1_3', difficulty: 'hard' });
    expect(o.missions.map((m) => m.name)).toEqual(['Die Brücke', 'Der Pass']);
    expect(o.difficulties).toEqual(['normal', 'hard']);
    expect(o.players.map((p) => p.name)).toEqual(['Durchschnitt', 'Anfänger']);
  });

  it('lists only the runs that arrived and opens the first lost one', () => {
    const cell = findBattleCell(exp, { mission: 'm1_3', difficulty: 'hard', player: 'average' })!;
    const rows = battleRows(cell);
    expect(rows).toHaveLength(31);
    expect(rows.every((r) => r.outcome !== ('notArrived' as string))).toBe(true);
    const seed = defaultSeed(rows)!;
    const first = rows.find((r) => r.seed === seed)!;
    expect(first.lost).toBe(true);
    expect(first.number).toBe(3);
    expect(battleOptionText(first)).toMatch(/^Lauf 3 · verloren in Runde \d+$/);
    expect(lostSummary(rows)).toBe('14 von 31 Kämpfen verloren');
  });

  it('opens the first battle when none was lost', () => {
    const cell = findBattleCell(exp, { mission: 'm1_3', difficulty: 'normal', player: 'average' })!;
    const rows = battleRows(cell);
    expect(rows.some((r) => r.lost)).toBe(false);
    expect(defaultSeed(rows)).toBe(rows[0]!.seed);
    expect(defaultSeed([])).toBeUndefined();
  });

  it('finds a cell by the key of an old address', () => {
    const key = exp.cells[3]!.key;
    expect(findBattleCell(exp, {}, key)?.axes.node).toBe('m1_2');
    expect(findBattleCell(exp, { mission: 'nope', difficulty: 'hard', player: 'average' })).toBeUndefined();
  });

  it('completes a selection with sensible fallbacks', () => {
    expect(completeSelection(exp, meta, { mission: 'm1_2', difficulty: 'hard', player: 'novice' }, 'average')).toEqual({ mission: 'm1_2', difficulty: 'hard', player: 'average' });
    expect(completeSelection(exp, meta, { mission: 'unknown' }, 'average')).toEqual({ mission: 'm1_3', difficulty: 'normal', player: 'average' });
    expect(completeSelection(exp, meta, { mission: 'm1_3', difficulty: 'hard', player: 'novice' })).toEqual({ mission: 'm1_3', difficulty: 'hard', player: 'novice' });
    expect(completeSelection({ ...exp, cells: [] } as ExperimentResult, meta, {})).toBeUndefined();
  });

  it('keeps the run number when the cell changes, else takes the default battle', () => {
    const hard = { mission: 'm1_3', difficulty: 'hard' as const, player: 'average' };
    const novice = new Set(battleRows(findBattleCell(exp, { ...hard, player: 'novice' })!).map((r) => r.seed));
    const keep = battleRows(findBattleCell(exp, hard)!).find((r) => novice.has(r.seed) && r.seed > 4)!.seed;
    expect(seedAfterChange(exp, { ...hard, player: 'novice' }, keep)).toBe(keep);
    expect(seedAfterChange(exp, hard, 9999)).toBe(defaultSeed(battleRows(findBattleCell(exp, hard)!)));
    expect(seedAfterChange(exp, { mission: 'zzz', difficulty: 'hard', player: 'average' }, keep)).toBeUndefined();
  });
});

describe('addresses of the Kampf view', () => {
  it('keeps the step and the chosen unit as own keys and returns to the view it came from', () => {
    const { route, redirect } = parseRoute('#/kampf/overview?mission=m1_3&difficulty=hard&player=average&seed=3&from=ursache&f=12&unit=h2');
    expect(redirect).toBeUndefined();
    expect(route).toMatchObject({ view: 'kampf', run: 'overview', seed: 3, from: 'ursache', extra: { f: '12', unit: 'h2' } });
    const back = applyPatch(route, { view: route.from! });
    expect(buildRoute(back)).toBe('#/ursache/overview?mission=m1_3&difficulty=hard&player=average');
  });

  it('turns an old protocol address into the new one', () => {
    const { route, redirect } = parseRoute('#/protokoll/overview/abc123/7');
    expect(route).toMatchObject({ view: 'kampf', run: 'overview', seed: 7, extra: { cell: 'abc123' } });
    expect(redirect).toBe('#/kampf/overview?seed=7&cell=abc123');
  });
});

describe('words of a battle', () => {
  const units = [{ id: 'avatar', name: 'Rhen' }];
  it('says how it ended in one sentence', () => {
    expect(outcomeSentence({ outcome: 'victory', turns: 12, units })).toBe('Gewonnen in Runde 12');
    expect(outcomeSentence({ outcome: 'defeat', turns: 8, defeatReason: 'unit_dies:avatar', units })).toBe('Verloren in Runde 8. Rhen ist gefallen.');
    expect(outcomeSentence({ outcome: 'defeat', turns: 8, defeatReason: 'company', units })).toBe('Verloren in Runde 8. Die ganze Truppe ist gefallen.');
    expect(outcomeSentence({ outcome: 'timeout', turns: 40, units })).toBe('Zeitgrenze nach 40 Runden');
    expect(defeatLine('defeat', units)).toBe('');
    expect(defeatLine(undefined, units)).toBe('');
  });

  it('makes a calm sentence of a describer line', () => {
    expect(plainReason('Grund: bester Angriff auf Räuber, Wert 12.3')).toBe('Bester Angriff auf Räuber.');
    expect(plainReason('Grund: hält die Stellung (kein Ziel in Reichweite)')).toBe('Hält die Stellung (kein Ziel in Reichweite).');
    expect(plainReason('Nebenziel: Dorf besuchen.')).toBe('Nebenziel: Dorf besuchen.');
    expect(plainReason('')).toBe('');
  });

  it('badges a token with a letter and the number a generic unit carries', () => {
    expect(unitBadge('Rhen')).toBe('R');
    expect(unitBadge('Bandit h3')).toBe('B3');
    expect(unitBadge('  lucan')).toBe('L');
  });

  it('orders score parts and writes signs with the true minus', () => {
    expect(partRows({ dealt: 4, threat: -1.5, grudge: 0.01 }).map((p) => p.word)).toEqual(['Schaden', 'Gefahr']);
    expect(signed(1.5)).toBe('+1,5');
    expect(signed(-0.34)).toBe('−0,3');
    expect(partRows(undefined)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// A tiny record by hand: two squad units, one foe, four steps over two rounds.
// ---------------------------------------------------------------------------------------------------------------------------------

const frame = (index: number, turn: number, team: 'player' | 'enemy', units: Frame['units'], extra: Partial<Frame> = {}): Frame => ({ index, commandIndex: index - 1, sub: 0, turn, team, text: [`Schritt ${index + 1}`], events: [], units, ...extra });
const U = (uid: string, x: number, y: number, hp: number, flags: string[] = []): Frame['units'][number] => [uid, x, y, hp, 20, flags];
const rec = {
  row: { downs: 1 },
  outcome: 'defeat',
  turns: 2,
  defeatReason: 'unit_dies:avatar',
  units: [
    { uid: 'a', id: 'avatar', name: 'Rhen', classId: 'soldier', className: 'Soldat', team: 'player', level: 3, fromRoster: true, maxHp: 20, firstFrame: 0 },
    { uid: 'b', id: 'h3', name: 'Bandit h3', classId: 'raider', className: 'Räuber', team: 'enemy', level: 3, fromRoster: false, maxHp: 20, firstFrame: 0 },
  ],
  frames: [
    frame(0, 1, 'player', [U('a', 1, 1, 20), U('b', 4, 1, 20)]),
    frame(1, 1, 'player', [U('a', 3, 1, 20), U('b', 4, 1, 20)], { actor: 'a', decision: { unit: 'a', kind: 'attack', target: 'b', score: 12.34, parts: { dealt: 8, threat: -1 }, note: '' } }),
    frame(2, 2, 'enemy', [U('a', 3, 1, 5), U('b', 4, 1, 20)], { text: [] }),
    frame(3, 2, 'enemy', [U('a', 3, 1, 0, ['downed', 'dead']), U('b', 4, 1, 20)]),
  ],
  summary: {
    perUnit: [{ uid: 'a', name: 'Rhen', team: 'player', damageDealt: 8, damageTaken: 20 }],
    losses: [
      { uid: 'a', name: 'Rhen', kind: 'downed', turn: 2, frame: 3, cause: 'strike', foesAlive: 1 },
      { uid: 'a', name: 'Rhen', kind: 'died', afterDown: true, turn: 2, frame: 3, cause: 'strike', foesAlive: 1 },
    ],
    foesAliveAtEnd: 1,
    playersAliveAtEnd: 0,
    damage: { player: 8, enemy: 20 },
  },
} as unknown as BattleRecord;

describe('reading a record', () => {
  it('steps by frame and by round, clamped', () => {
    const f = rec.frames;
    expect(stepFrame(f, 0, 'frame', -1)).toBe(0);
    expect(stepFrame(f, 1, 'frame', 1)).toBe(2);
    expect(stepFrame(f, 3, 'frame', 1)).toBe(3);
    expect(stepFrame(f, 0, 'round', 1)).toBe(2);
    expect(stepFrame(f, 3, 'round', -1)).toBe(2);
    expect(stepFrame(f, 2, 'round', -1)).toBe(0);
    expect(stepFrame(f, 3, 'round', 1)).toBe(3);
  });

  it('reads the step from the address, one-based', () => {
    expect(frameFromRoute(undefined, 4)).toBe(0);
    expect(frameFromRoute('3', 4)).toBe(2);
    expect(frameFromRoute('99', 4)).toBe(3);
    expect(frameFromRoute('x', 4)).toBe(0);
    expect(frameFromRoute('0', 4)).toBe(0);
  });

  it('puts the round in the first column once per round', () => {
    const rows = logRows(rec.frames, '(nichts)', (fr) => !!fr.decision);
    expect(rows.map((r) => r.firstOfRound)).toEqual([true, false, true, false]);
    expect(rows[2]!.head).toBe('(nichts)');
    expect(rows[1]!.mistake).toBe(true);
    expect(roundStarts(rec.frames)).toEqual([{ round: 1, frame: 0 }, { round: 2, frame: 2 }]);
    expect(scrubPercent(1, 4)).toBeCloseTo(33.33, 1);
    expect(scrubPercent(0, 1)).toBe(0);
    expect([labelEvery(8), labelEvery(20), labelEvery(40)]).toEqual([1, 2, 5]);
  });

  it('marks a fallen unit once, even when it died after going down', () => {
    expect(fallMarkers(rec)).toEqual([{ frame: 3, round: 2, name: 'Rhen', kind: 'downed' }]);
    expect(unitState(rec.frames[3]!.units[0]!)).toBe('dead');
    expect(unitState(U('x', -1, -1, 5))).toBe('gone');
    expect(battleFacts(rec)).toEqual({ rounds: 2, downs: 1, deaths: 1, foesAtEnd: 1 });
  });

  it('describes the chosen unit and the AI reason in one sentence', () => {
    const f = rec.frames[1]!;
    const u = unitFacts(rec, f, 'a')!;
    expect(u).toMatchObject({ side: 'Trupp', hp: 20, maxHp: 20, x: 3, y: 1, dealt: 8, taken: 20, state: 'ok' });
    expect(unitFacts(rec, rec.frames[3]!, 'a')?.stateWord).toBe('gefallen');
    expect(unitFacts(rec, f, undefined)).toBeUndefined();
    expect(unitFacts(rec, f, 'zzz')).toBeUndefined();
    const reason = reasonOf(rec, f)!;
    expect(reason.actorName).toBe('Rhen');
    expect(reason.sentence).toMatch(/^Bester Angriff auf Bandit h3\.$/);
    expect(reason.parts.map((p) => p.word)).toEqual(['Schaden', 'Gefahr']);
    expect(reasonOf(rec, rec.frames[2]!)).toBeUndefined();
  });
});

describe('board geometry', () => {
  it('places tiles and pulls arrows back from their target', () => {
    expect(tileCentre(0, 0)).toEqual([MARGIN + TILE / 2, MARGIN + TILE / 2]);
    const l = arrowLine([0, 0], [2, 0], 0.5);
    expect(l.x1).toBe(MARGIN + TILE / 2);
    expect(l.x2).toBe(MARGIN + TILE / 2 + 2 * TILE - TILE / 2);
    expect(arrowLine([1, 1], [1, 1], 0.5).x2).toBe(tileCentre(1, 1)[0]);
    expect(hpFraction(5, 20)).toBe(0.25);
    expect(hpFraction(-3, 20)).toBe(0);
    expect(hpFraction(3, 0)).toBe(0);
  });

  it('sorts terrain into four kinds with a letter where colour would be needed', () => {
    const t = (id: string, cost: Record<string, number | null>, extra = {}) => terrainLook({ id, name: id, defence: 0, avoid: 0, heal: 0, cost, ...extra });
    expect(t('wall', { foot: null, flier: null }).kind).toBe('blocked');
    expect(t('river', { foot: 3 }).kind).toBe('water');
    expect(t('forest', { foot: 2 })).toEqual({ kind: 'rough', glyph: 'W' });
    expect(t('meadow', { foot: 1 }, { defence: 1 }).kind).toBe('rough');
    expect(t('plain', { foot: 1 })).toEqual({ kind: 'open', glyph: '' });
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// The view root with the fixture
// ---------------------------------------------------------------------------------------------------------------------------------

interface Dump {
  text: string;
  classes: string[];
  nodes: Array<{ tag: string; props: Record<string, unknown> }>;
}
/** text, classes and elements of a vnode tree; function components are called, except those kept (they use hooks) */
function dump(n: ComponentChild, keep: unknown[]): Dump {
  const out: Dump = { text: '', classes: [], nodes: [] };
  const walk = (x: ComponentChild): void => {
    if (x === null || x === undefined || typeof x === 'boolean') return;
    if (typeof x === 'string' || typeof x === 'number') {
      out.text += ` ${String(x)}`;
      return;
    }
    if (Array.isArray(x)) return x.forEach(walk);
    const v = x as VNode<Record<string, unknown>>;
    if (typeof v.type === 'function') {
      if (keep.includes(v.type)) {
        out.nodes.push({ tag: `<${v.type.name}>`, props: v.props });
        return;
      }
      return walk((v.type as (p: unknown) => ComponentChild)(v.props));
    }
    out.nodes.push({ tag: v.type, props: v.props });
    if (typeof v.props.class === 'string') out.classes.push(...v.props.class.split(' '));
    walk(v.props.children as ComponentChild);
  };
  walk(n);
  out.text = out.text.replace(/\s+/g, ' ').trim();
  return out;
}

const view = (route: Partial<ViewProps['route']> = {}, withRun = true): ViewProps => ({
  route: { view: 'kampf', run: 'overview', extra: {}, ...route },
  navigate: () => undefined,
  hrefFor: (p) => `#/${p.view ?? 'kampf'}`,
  meta,
  experiments: withRun ? ([{ id: 'overview' }] as ViewProps['experiments']) : [],
  run: withRun ? { id: 'overview', entry: { id: 'overview' } as never, exp, axes: axesOf(exp), reference: 'average', stale: false } : undefined,
});
const KEEP = [BattleScreen, InspectorSlot, ToolbarSlot];

describe('Kampf view root', () => {
  it('opened empty it offers the picker with lost battles first', () => {
    const d = dump(Kampf(view()), KEEP);
    expect(d.text).toContain('Welchen Kampf möchtest du sehen?');
    for (const word of ['Mission', 'Schwierigkeit', 'Spielertyp', 'Läufe']) expect(d.text).toContain(word);
    expect(d.text).toContain('Die Brücke');
    expect(d.text).toContain('Normal');
    expect(d.text).toContain('Durchschnitt');
    // the first list row is a lost battle: the default cell is normal, which lost none, so pick the hard one
    const hard = dump(Kampf(view({ mission: 'm1_3', difficulty: 'hard', player: 'average' })), KEEP);
    expect(hard.text).toContain('14 von 31 Kämpfen verloren');
    const first = hard.text.indexOf('Lauf 3');
    expect(first).toBeGreaterThan(-1);
    expect(hard.text.indexOf('gewonnen in Runde')).toBeGreaterThan(first);
    expect(hard.nodes.filter((n) => n.tag === 'select')).toHaveLength(3);
    expect(hard.text).not.toMatch(/Seed|seed|Konfidenz/);
  });

  it('has an empty and a missing-run form with one action each', () => {
    const none = dump(Kampf(view({}, false)), KEEP);
    expect(none.text).toContain('Noch kein Lauf gespeichert');
    expect(none.text).toContain('Lauf starten');
    const missing = dump(Kampf({ ...view({ run: 'weg' }, false), experiments: [{ id: 'overview' }] as ViewProps['experiments'] }), KEEP);
    expect(missing.text).toContain('Lauf „weg“ nicht gefunden');
    const loading = dump(Kampf({ ...view({}, false), experiments: [{ id: 'overview' }] as ViewProps['experiments'] }), KEEP);
    expect(loading.nodes.some((n) => n.props['aria-busy'] === 'true')).toBe(true);
    expect(dump(Kampf(view({ mission: 'm1_3', difficulty: 'hard', player: 'average', seed: 424242 })), KEEP).text).toContain('Lauf 424242 gibt es in dieser Auswahl nicht');
  });

  it('mounts the battle screen for a seed of the selected cell', () => {
    const cell = findBattleCell(exp, { mission: 'm1_3', difficulty: 'hard', player: 'average' })!;
    const seed = defaultSeed(battleRows(cell))!;
    const d = dump(Kampf(view({ mission: 'm1_3', difficulty: 'hard', player: 'average', seed, from: 'ursache' })), KEEP);
    const screen = d.nodes.find((n) => n.tag === '<BattleScreen>')!;
    expect(screen.props).toMatchObject({ seed, sel: { mission: 'm1_3', difficulty: 'hard', player: 'average' } });
    expect((screen.props.cell as { key: string }).key).toBe(cell.key);
  });
});
