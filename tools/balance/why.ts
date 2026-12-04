/**
 * Balancing lab: "why do we lose". Records the lost runs of one experiment cell and aggregates what ended them: who went down in which
 * round, by which foe and which kind of damage, how many foes were still standing, which player units did little. The aggregation is
 * a pure function over `BattleRecord`s, the recording itself is `recordRun`.
 */
import { existsSync } from 'node:fs';
import type { BattleRecord, CellResult } from '../../src/lab/balanceTypes';
import { loadContentWithOverrides } from '../simOverrides';
import { contentHash, engineHash, recorderHash } from './store';
import { loadRecord, recordFile, recordRun, saveRecord } from './record';

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const f1 = (x: number) => (Math.round(x * 10) / 10).toString();
const count = (xs: string[]): Array<[string, number]> => {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
};
const top = (xs: string[], n = 5) => count(xs).slice(0, n).map(([k, c]) => `${k} ${c}x`).join(', ');
const med = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)]! : 0);

/** The lines `pnpm balance why` prints for a set of lost-run records of one cell. */
export function whyLines(label: string, runsTotal: number, lostTotal: number, records: BattleRecord[]): string[] {
  const out: string[] = [];
  if (!records.length) return [`${label}: no lost runs (${runsTotal} runs)`];
  out.push(`${label}: ${lostTotal} of ${runsTotal} runs not won, ${records.length} recorded (seeds ${records.map((r) => r.seed).join(', ')})`);
  out.push(`Outcomes: ${top(records.map((r) => (r.outcome === 'defeat' ? `Niederlage (${r.units.find((u) => u.id === r.defeatReason)?.name ?? r.defeatReason ?? '?'})` : r.outcome === 'timeout' ? 'Zeitlimit' : r.outcome)))}`);
  out.push(`Ended in round: median ${med(records.map((r) => r.turns))} (${Math.min(...records.map((r) => r.turns))}-${Math.max(...records.map((r) => r.turns))})`);

  // one entry per unit and run: the `died` of a unit that was downed before is the same unit going out, listed apart
  const allLosses = records.flatMap((r) => r.summary.losses.map((l) => ({ ...l, rec: r })));
  const losses = allLosses.filter((l) => !l.afterDown);
  const finishedOff = allLosses.filter((l) => l.afterDown);
  const cls = (l: (typeof losses)[number]) => (l.by ? (l.rec.units.find((u) => u.uid === l.by)?.className ?? l.byName ?? l.by) : '-');
  const firsts = records.flatMap((r) => (r.summary.losses[0] ? [r.summary.losses[0].name] : []));
  out.push('');
  out.push(`Player units out: ${losses.length} in ${records.length} runs (${f1(losses.length / records.length)} per run); first to go down: ${top(firsts) || '-'}`);
  out.push(`  who: ${top(losses.map((l) => l.name))}`);
  out.push(`  in round: ${count(losses.map((l) => String(l.turn)))
    .sort((a, b) => Number(a[0]) - Number(b[0]))
    .map(([t, c]) => `R${t} ${c}x`)
    .join(', ')}`);
  out.push(`  by foe class: ${top(losses.map(cls))}`);
  out.push(`  by damage: ${top(losses.map((l) => l.cause))}`);
  if (finishedOff.length) out.push(`  died after being downed: ${finishedOff.length} (${top(finishedOff.map((l) => (l.cause === 'bleed' ? 'bled out' : `finished off by ${l.byName ?? l.cause}`)))})`);
  out.push(`  blow that did it: avg ${f1(avg(losses.flatMap((l) => (l.damage !== undefined ? [l.damage] : []))))} damage`);
  out.push(`  foes still standing at those moments: avg ${f1(avg(losses.map((l) => l.foesAlive)))}; at the end of the battle: avg ${f1(avg(records.map((r) => r.summary.foesAliveAtEnd)))}`);

  // who killed the most (foe side), over all losses
  const killers = count(allLosses.flatMap((l) => (l.by ? [l.byName ?? l.by] : []))).slice(0, 4);
  if (killers.length) out.push(`  most dangerous foes: ${killers.map(([k, c]) => `${k} ${c}x`).join(', ')}`);

  // player damage per roster unit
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
  const rows = [...perId.values()].sort((a, b) => avg(a.dealt) - avg(b.dealt));
  const meanDealt = avg(rows.map((r) => avg(r.dealt)));
  out.push('');
  out.push(`Player units by damage dealt (avg per run; the company mean is ${f1(meanDealt)}; * = under half of it):`);
  for (const r of rows)
    out.push(`  ${r.name.padEnd(14)} ${f1(avg(r.dealt)).padStart(6)} damage  ${f1(avg(r.kills)).padStart(4)} kills  out in ${r.out}/${r.dealt.length} runs, on the map until R${f1(avg(r.until))}${avg(r.dealt) < meanDealt / 2 ? ' *' : ''}`);
  const dealt = avg(records.map((r) => r.summary.damage.player));
  const took = avg(records.map((r) => r.summary.damage.enemy));
  out.push(`Damage per run: company dealt ${f1(dealt)}, foes dealt ${f1(took)}`);

  out.push('');
  out.push('Per run:');
  for (const r of records) {
    const out1 = r.summary.losses.filter((l) => !l.afterDown);
    const first = out1
      .slice(0, 4)
      .map((l) => `${l.name} R${l.turn} ${l.by ? `by ${l.byName ?? l.by} ` : ''}(${l.cause}${l.damage !== undefined ? ` ${l.damage}` : ''})`)
      .join('; ');
    out.push(`  seed ${r.seed}: ${r.outcome === 'defeat' ? `defeat R${r.turns} (${r.units.find((u) => u.id === r.defeatReason)?.name ?? r.defeatReason ?? '?'})` : r.outcome} - out: ${first || 'nobody'}${out1.length > 4 ? ` +${out1.length - 4}` : ''}; foes alive at the end ${r.summary.foesAliveAtEnd}`);
  }
  return out;
}

/**
 * Records every run of `cell` that was not won (up to `limit`), reusing record files that match the current content and engine, and
 * returns them. `onProgress` is called after each run.
 */
export function recordLostRuns(cell: CellResult, limit: number, onProgress?: (done: number, total: number, seed: number) => void): { records: BattleRecord[]; lost: number } {
  const lostRows = cell.runs.filter((r) => r.outcome !== 'victory' && r.outcome !== 'notArrived');
  const wanted = lostRows.slice(0, limit);
  const loaded = loadContentWithOverrides(cell.spec.overrides ?? []);
  const content = contentHash();
  const engine = engineHash();
  const recorder = recorderHash();
  const records: BattleRecord[] = [];
  wanted.forEach((row, i) => {
    const file = recordFile(cell.key, row.seed);
    let rec: BattleRecord | undefined;
    if (existsSync(file)) {
      const stored = loadRecord(file);
      if (stored.contentHash === content && stored.engineHash === engine && stored.recorderHash === recorder) rec = stored;
    }
    if (!rec) {
      rec = recordRun({ ...cell.spec, label: cell.label }, row.seed, { run: row.run, expected: row, cellKey: cell.key, loaded });
      saveRecord(rec);
    }
    records.push(rec);
    onProgress?.(i + 1, wanted.length, row.seed);
  });
  return { records, lost: lostRows.length };
}
