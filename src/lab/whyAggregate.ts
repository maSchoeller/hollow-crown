/**
 * Balancing lab: "why do we lose" as data. A pure aggregation over the `BattleRecord`s of the lost runs of one cell: who goes down, in
 * which round, to which foe class and damage type, how many foes stood, how much damage each player unit did, and for each lost run the
 * frame of its first loss (the viewer links there). The text lines of `pnpm balance why` (tools/balance/why.ts) stay as they are.
 */
import type { BattleRecord } from './balanceTypes';

export interface WhyCount {
  /** stable key (unit name, class name, cause id, round number as text) */
  key: string;
  n: number;
}

export interface WhyUnitRow {
  id: string;
  name: string;
  /** average damage dealt per recorded run */
  dealt: number;
  kills: number;
  /** runs in which the unit went down or died */
  outRuns: number;
  runs: number;
  /** average last round on the map */
  untilTurn: number;
}

export interface WhyRun {
  seed: number;
  outcome: BattleRecord['outcome'];
  turns: number;
  /** German name of the defeat reason (the lord's name) or the raw reason */
  reason: string;
  foesAliveAtEnd: number;
  /** the first player unit that went down: where the viewer jumps to */
  firstLoss?: { frame: number; turn: number; name: string; cause: string; by?: string };
  lossCount: number;
}

export interface WhyAggregate {
  recorded: number;
  /** outcome words per run: `Niederlage (Lucan)`, `Zeitlimit` */
  outcomes: WhyCount[];
  endRound: { min: number; median: number; max: number };
  /** player units out (downed or died without being downed before), over all recorded runs */
  losses: number;
  lossesPerRun: number;
  firstToFall: WhyCount[];
  whoFell: WhyCount[];
  /** round → how many units went down in it */
  byRound: WhyCount[];
  byFoeClass: WhyCount[];
  /** `strike`, `burn`, `fire`, `item`, `trap`, `bleed` */
  byCause: WhyCount[];
  finishedOff: number;
  /** average damage of the blow that did it */
  blowAvg: number;
  foesAtLossAvg: number;
  foesAtEndAvg: number;
  dangerousFoes: WhyCount[];
  units: WhyUnitRow[];
  /** mean of `units[].dealt`: units under half of it are the weak links */
  meanDealt: number;
  damage: { player: number; enemy: number };
  runs: WhyRun[];
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const med = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)]! : 0);
const count = (xs: string[]): WhyCount[] => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m].map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n || (a.key < b.key ? -1 : 1));
};

export function reasonName(r: BattleRecord): string {
  return r.defeatReason ? (r.units.find((u) => u.id === r.defeatReason)?.name ?? r.defeatReason) : '';
}

export function aggregateWhy(records: BattleRecord[]): WhyAggregate {
  const all = records.flatMap((r) => r.summary.losses.map((l) => ({ ...l, rec: r })));
  const losses = all.filter((l) => !l.afterDown);
  const finished = all.filter((l) => l.afterDown);
  const foeClass = (l: (typeof losses)[number]) => (l.by ? (l.rec.units.find((u) => u.uid === l.by)?.className ?? l.byName ?? l.by) : '–');

  const perId = new Map<string, { name: string; dealt: number[]; kills: number[]; until: number[]; out: number }>();
  for (const r of records)
    for (const s of r.summary.perUnit) {
      if (s.team !== 'player') continue;
      const id = r.units.find((u) => u.uid === s.uid)!.id;
      const e = perId.get(id) ?? { name: s.name, dealt: [], kills: [], until: [], out: 0 };
      e.dealt.push(s.damageDealt);
      e.kills.push(s.kills);
      e.until.push(s.untilTurn);
      if (s.fate === 'downed' || s.fate === 'died') e.out++;
      perId.set(id, e);
    }
  const units = [...perId].map(([id, e]): WhyUnitRow => ({ id, name: e.name, dealt: avg(e.dealt), kills: avg(e.kills), outRuns: e.out, runs: e.dealt.length, untilTurn: avg(e.until) })).sort((a, b) => a.dealt - b.dealt);
  const turns = records.map((r) => r.turns);
  const rounds = count(losses.map((l) => String(l.turn))).sort((a, b) => Number(a.key) - Number(b.key));

  return {
    recorded: records.length,
    outcomes: count(records.map((r) => (r.outcome === 'defeat' ? `Niederlage${reasonName(r) ? ` (${reasonName(r)})` : ''}` : r.outcome === 'timeout' ? 'Zeitlimit' : r.outcome))),
    endRound: { min: turns.length ? Math.min(...turns) : 0, median: med(turns), max: turns.length ? Math.max(...turns) : 0 },
    losses: losses.length,
    lossesPerRun: records.length ? losses.length / records.length : 0,
    firstToFall: count(records.flatMap((r) => (r.summary.losses[0] ? [r.summary.losses[0].name] : []))),
    whoFell: count(losses.map((l) => l.name)),
    byRound: rounds,
    byFoeClass: count(losses.map(foeClass)),
    byCause: count(losses.map((l) => l.cause)),
    finishedOff: finished.length,
    blowAvg: avg(losses.flatMap((l) => (l.damage !== undefined ? [l.damage] : []))),
    foesAtLossAvg: avg(losses.map((l) => l.foesAlive)),
    foesAtEndAvg: avg(records.map((r) => r.summary.foesAliveAtEnd)),
    dangerousFoes: count(all.flatMap((l) => (l.by ? [l.byName ?? l.by] : []))).slice(0, 5),
    units,
    meanDealt: avg(units.map((u) => u.dealt)),
    damage: { player: avg(records.map((r) => r.summary.damage.player)), enemy: avg(records.map((r) => r.summary.damage.enemy)) },
    runs: records.map((r): WhyRun => {
      const first = r.summary.losses.find((l) => !l.afterDown);
      return {
        seed: r.seed,
        outcome: r.outcome,
        turns: r.turns,
        reason: reasonName(r),
        foesAliveAtEnd: r.summary.foesAliveAtEnd,
        ...(first ? { firstLoss: { frame: first.frame, turn: first.turn, name: first.name, cause: first.cause, ...(first.byName ? { by: first.byName } : {}) } } : {}),
        lossCount: r.summary.losses.filter((l) => !l.afterDown).length,
      };
    }),
  };
}
