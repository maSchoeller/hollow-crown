/**
 * One mission, many runs (`pnpm sim <mapId>`): each run is a pure function of its seed (`simulateMapRun`), so the runs can go to
 * worker threads in any order and are summed up in run order afterwards (`summarizeMap`, Testlabor S1/S2).
 */
import {
  addToRoster,
  autoplay,
  beginBattle,
  finishBattle,
  findNode,
  levelUp,
  mapOf,
  newCampaign,
  nodeAct,
  nodeLevel,
  nodesUpTo,
  promote,
  promotionTargets,
  sideObjectiveDone,
  type AutoStopped,
  type AutoTrace,
  type BattleState,
  type CampaignState,
  type DeathMode,
  type Difficulty,
  type GameData,
  type GameEvent,
  type SimBattleStyle,
} from '../src/core';
import { mapForDifficulty } from '../src/core/battle/difficultyMap';
import { percentile, turnStats } from '../src/lab/balanceStats';
import type { TurnStats } from '../src/lab/balanceTypes';
import { applyNodeRewards, entryCampaign, simProfile } from './simCampaign';

export interface MapSimOptions {
  node: string;
  difficulty: Difficulty;
  /** difficulty of the missions played before the target (chained runs) */
  chainDifficulty: Difficulty;
  deathMode: DeathMode;
  /** play the missions before the target with autoplay (default), or start with a fresh roster */
  chained: boolean;
  /** `--flag name=value` as given */
  flags: string[];
  /** `--leave` companions */
  leave: string[];
  /** `--promote a|b` (story 10.3): before the mission every unit of the promotion level rises to its first (a) or second (b) path */
  promote?: 'a' | 'b';
  /** `--profile`: the simulated player of `simulation.profiles` (its battle part, also in the chain before the target) */
  profile?: string;
}

/** One run. `arrived` is false when a chained run lost a mission before the target. */
export interface MapRun {
  run: number;
  seed: number;
  arrived: boolean;
  outcome?: 'victory' | 'defeat' | 'timeout';
  defeatReason?: string;
  turns?: number;
  /** every fall to 0 HP during the battle (stats.downs), also those rescued later */
  downs?: number;
  /** player units down or dead at the end */
  fallen?: string[];
  /** defeat objectives about a unit that was lost */
  lost?: string[];
  villages?: number;
  recruited?: string[];
  /** side objective id → fulfilled (counts only on a victory, as in `finishBattle`) */
  side?: Record<string, boolean>;
  /** with the knob `sideObjectives`: per side objective, was it pursued and when was it given up (not a fulfilment) */
  sidePlan?: Record<string, { tried: boolean; lostAtTurn?: number }>;
  /** traps of the company that sprang (story 10.5) */
  traps?: number;
  ms?: number;
}

const AVATAR = { name: 'Rhen', pronoun: 'they', portrait: 'avatar_a', affinity: 'wind' } as const;

/**
 * The act a node belongs to, and every node up to it in play order. A node of a later act (story 11.4) brings the acts before it
 * along: they count as done, so position level, companions and rewards are those of a company that played its way here.
 */
const actOrder = (d: GameData, nodeId: string) => {
  const act = nodeAct(d, nodeId) ?? 1;
  return { act, order: nodesUpTo(d, act).map((n) => n.id) };
};

/**
 * `--fresh`: the company stands at the node without having played. In act 1 it is a level-1 roster as before. In a later act the
 * earlier acts are done with their rewards (`entryCampaign`, as `--campaign act2 --start expected` and `__hc.devNode` build it) and
 * everyone stands on the node's position level, since a level-1 company against enemies on P says nothing.
 */
export function campaignAt(d: GameData, seed: number, nodeId: string, difficulty: Difficulty, deathMode: DeathMode) {
  const { act, order } = actOrder(d, nodeId);
  const idx = order.indexOf(nodeId);
  const c = act > 1 ? entryCampaign(d, seed, { act, difficulty, deathMode }) : newCampaign(d, seed, { difficulty, deathMode }, { ...AVATAR });
  // recruit chars who would have joined before this node
  for (const ch of Object.values(d.chars)) {
    const j = order.indexOf(ch.joins);
    if (j >= 0 && j < idx && !c.roster.some((u) => u.id === ch.id)) addToRoster(d, c, ch.id);
  }
  c.completed = order.slice(0, idx);
  if (act > 1) {
    // the campaign stands in the node's act (`BattleState.act`: season, level cap, EP share, relics), as `labCampaign` does
    c.act = act;
    const level = nodeLevel(d, c, findNode(d, nodeId)!);
    for (const u of c.roster) while (u.level < level) levelUp(d, u, c.rng);
  }
  return c;
}

/**
 * Plays the campaign up to the target node with autoplay so units carry their progression; null if a mission before it is lost.
 * In a later act the acts before it are not replayed (that is what `--campaign act2` is for): the run starts at the entry of the
 * act (`campaignAt`) and chains this act's own story nodes before the target.
 */
export function campaignChained(d: GameData, seed: number, nodeId: string, difficulty: Difficulty, chainDifficulty: Difficulty, deathMode: DeathMode, battle?: Partial<SimBattleStyle>) {
  const { act } = actOrder(d, nodeId);
  const first = d.acts[act]!.nodes[0]!.id;
  // the missions before the target can run on another difficulty (e.g. hard target with a normal chain, so enough runs arrive)
  let c: CampaignState = act > 1 ? campaignAt(d, seed, first, chainDifficulty, deathMode) : newCampaign(d, seed, { difficulty: chainDifficulty, deathMode }, { ...AVATAR });
  for (const n of d.acts[act]!.nodes) {
    if (n.id === nodeId) {
      c.settings.difficulty = difficulty;
      return c;
    }
    // in a later act a chained run plays the story line, as `--campaign` does without `--order`; act 1 keeps playing every node
    if ((act > 1 && n.kind !== 'story') || !d.maps[n.map]) continue;
    const { state } = autoplay(d, beginBattle(d, c, n.id, c.roster.map((u) => u.id)).state, undefined, battle);
    if (state.outcome !== 'victory') return null;
    c = finishBattle(d, c, state).campaign;
    applyNodeRewards(d, c, n.id);
  }
  return c;
}

/** `--flag`, `--leave`, `--promote` on the company right before the battle (mutates `c`). */
export function prepareRoster(data: GameData, c: CampaignState, o: Pick<MapSimOptions, 'flags' | 'leave' | 'promote'>): void {
  for (const f of o.flags) {
    const [name, value] = f.split('=');
    c.flags[name!] = value === undefined ? true : /^-?\d+$/.test(value) ? Number(value) : value;
  }
  c.roster = c.roster.filter((u) => !o.leave.includes(u.id));
  if (o.promote)
    for (const u of c.roster) {
      const paths = promotionTargets(data, u.classId);
      if (u.level < data.balance.levels.promoteFrom || paths.length === 0) continue;
      promote(data, u, paths[o.promote === 'b' ? paths.length - 1 : 0]!);
    }
}

/** What `playMapBattle` returns besides the run row: how autoplay stopped, the start state and the end state (for the lab's rows and records). */
export interface MapBattle {
  row: MapRun;
  stopped: AutoStopped;
  start: BattleState;
  /** the events `beginBattle` returned (opening phase banner, turn-1 triggers); not part of the command log */
  startEvents: GameEvent[];
  state: BattleState;
  events: GameEvent[];
}

/** The battle of one run: the company `c` goes into `nodeId` (deploy order `deploy`), autoplay plays it with `battle`. Optional `trace` is handed to autoplay. */
export function playMapBattle(data: GameData, c: CampaignState, nodeId: string, battle: Partial<SimBattleStyle> | undefined, deploy: string[], run: number, seed: number, trace?: AutoTrace): MapBattle {
  const t0 = performance.now();
  const begun = beginBattle(data, c, nodeId, deploy);
  const start = begun.state;
  const { state, events, stopped, side: sidePlan } = autoplay(data, start, undefined, battle, trace);
  const ms = performance.now() - t0;
  const map = mapOf(data, state);
  const lost: string[] = [];
  if (state.outcome === 'defeat')
    for (const d of map.objectives.defeat) {
      const u = 'unit' in d ? state.units.find((x) => x.id === d.unit) : undefined;
      if (u && (u.downed || u.gone === 'dead')) lost.push(u.id);
    }
  const victory = state.outcome === 'victory';
  const row: MapRun = {
    run,
    seed,
    arrived: true,
    outcome: state.outcome ?? 'timeout',
    ...(state.defeatReason ? { defeatReason: state.defeatReason } : {}),
    turns: state.turn,
    downs: state.stats.downs,
    fallen: state.units.filter((u) => u.team === 'player' && (u.gone === 'dead' || u.downed)).map((u) => u.id),
    lost,
    villages: state.stats.villagesVisited.length,
    recruited: [...state.stats.recruited],
    side: Object.fromEntries(map.objectives.side.map((s) => [s.id, victory && sideObjectiveDone(data, state, s)])),
    ...(sidePlan ? { sidePlan } : {}),
    traps: events.filter((e) => e.t === 'trapTriggered').length,
    ms,
  };
  return { row, stopped, start, startEvents: begun.events, state, events };
}

export function simulateMapRun(data: GameData, o: MapSimOptions, run: number, seed: number): MapRun {
  const battle = simProfile(data, o.profile)?.battle;
  const c = o.chained ? campaignChained(data, seed, o.node, o.difficulty, o.chainDifficulty, o.deathMode, battle) : campaignAt(data, seed, o.node, o.difficulty, o.deathMode);
  if (!c) return { run, seed, arrived: false };
  prepareRoster(data, c, o);
  return playMapBattle(data, c, o.node, battle, c.roster.map((u) => u.id), run, seed).row;
}

export { percentile, turnStats, type TurnStats };

export interface MapSummary {
  kind: 'map';
  node: string;
  map: string;
  options: MapSimOptions & { runs: number; seed: number };
  sets: Record<string, unknown>;
  runs: number;
  /** runs that reached the target mission */
  arrived: number;
  arrivalRate: number;
  winRate: number;
  avgTurns: number | null;
  turns: TurnStats;
  avgDowns: number;
  villagesPerRun: number;
  /** traps that sprang per arrived run (story 10.5) */
  trapsPerRun: number;
  /** player units down or dead at the end, outcomes other than victory, defeat units lost */
  causes: Record<string, number>;
  recruited: Record<string, number>;
  /** per side objective: type, runs that fulfilled it, rate over the arrived runs */
  side: Record<string, { type: string; turns?: number; done: number; rate: number }>;
  /** all side objectives in the same run */
  allSide: { done: number; rate: number } | null;
  timing: { msPerRun: number; seconds: number; workers: number };
  perRun: MapRun[];
}

/** Sums the runs in run order; the same runs give the same summary whatever order they finished in. */
export function summarizeMap(data: GameData, o: MapSimOptions & { runs: number; seed: number }, sets: Record<string, unknown>, runs: MapRun[], timing: MapSummary['timing']): MapSummary {
  const all = [...runs].sort((a, b) => a.run - b.run);
  const played = all.filter((r) => r.arrived);
  const wins = played.filter((r) => r.outcome === 'victory');
  const per = (n: number, d: number) => n / Math.max(1, d);
  const causes: Record<string, number> = {};
  const recruited: Record<string, number> = {};
  const add = (rec: Record<string, number>, k: string) => (rec[k] = (rec[k] ?? 0) + 1);
  for (const r of played) {
    for (const u of r.fallen ?? []) add(causes, u);
    if (r.outcome !== 'victory') add(causes, `outcome:${r.outcome}${r.defeatReason ? `:${r.defeatReason}` : ''}`);
    for (const u of r.lost ?? []) add(causes, `lost:${u}`);
    for (const u of r.recruited ?? []) add(recruited, u);
  }
  const node = findNode(data, o.node)!;
  const sideDefs = mapForDifficulty(data.maps[node.map]!, o.difficulty).objectives.side;
  const side = Object.fromEntries(
    sideDefs.map((s) => {
      const done = played.filter((r) => r.side?.[s.id]).length;
      return [s.id, { type: s.type, ...(s.turns !== undefined ? { turns: s.turns } : {}), done, rate: per(done, played.length) }];
    }),
  );
  const allDone = played.filter((r) => sideDefs.every((s) => r.side?.[s.id])).length;
  const winTurns = wins.map((r) => r.turns!);
  return {
    kind: 'map',
    node: node.id,
    map: node.map,
    options: o,
    sets,
    runs: all.length,
    arrived: played.length,
    arrivalRate: per(played.length, all.length),
    winRate: per(wins.length, played.length),
    avgTurns: wins.length ? per(winTurns.reduce((a, b) => a + b, 0), wins.length) : null,
    turns: turnStats(winTurns),
    avgDowns: per(played.reduce((a, r) => a + (r.downs ?? 0), 0), played.length),
    villagesPerRun: per(played.reduce((a, r) => a + (r.villages ?? 0), 0), played.length),
    trapsPerRun: per(played.reduce((a, r) => a + (r.traps ?? 0), 0), played.length),
    causes,
    recruited,
    side,
    allSide: sideDefs.length ? { done: allDone, rate: per(allDone, played.length) } : null,
    timing,
    perRun: all,
  };
}

const pct = (x: number) => `${(x * 100).toFixed(0)} %`;

/** Text output: the three lines of before, then rounds, side objectives and a hint when few chained runs arrive. */
export function printMap(s: MapSummary): void {
  const o = s.options;
  console.log(`${s.node} (${s.map}) – ${s.arrived}/${s.runs} runs ${o.chained ? '(chained campaign)' : '(fresh roster)'}, ${o.difficulty}/${o.deathMode}${o.promote ? `, promoted to path ${o.promote}` : ''}${o.profile ? `, profile ${o.profile}` : ''}`);
  console.log(
    `win rate ${pct(s.winRate)}, avg turns ${(s.avgTurns ?? 0).toFixed(1)}, median turns ${s.turns.p50 ?? '-'}, avg losses ${s.avgDowns.toFixed(2)}, avg ${s.timing.msPerRun.toFixed(0)} ms/run`,
  );
  console.log('downs/deaths:', JSON.stringify(s.causes));
  console.log(`villages/run ${s.villagesPerRun.toFixed(1)}, recruited: ${JSON.stringify(s.recruited)}${s.trapsPerRun ? `, traps sprung/run ${s.trapsPerRun.toFixed(1)}` : ''}`);
  const dist = Object.entries(s.turns.dist)
    .map(([t, n]) => `${t}:${n}`)
    .join(' ');
  console.log(`turns p10/p50/p90 ${s.turns.p10 ?? '-'}/${s.turns.p50 ?? '-'}/${s.turns.p90 ?? '-'} (won runs, rounds:count ${dist || '-'})`);
  const side = Object.entries(s.side).map(([id, x]) => `${id}${x.type === 'turn_limit' ? ` (≤${x.turns})` : ''} ${x.done}/${s.arrived} ${pct(x.rate)}`);
  if (side.length) console.log(`side ${side.join(', ')}; all ${s.allSide!.done}/${s.arrived} ${pct(s.allSide!.rate)} (only on victory; autoplay does not chase side objectives)`);
  if (o.chained && s.arrivalRate < 0.5)
    console.log(`only ${s.arrived} of ${s.runs} chained runs arrived (${pct(s.arrivalRate)}): try --chain easy or --fresh for more runs at the target`);
  if (Object.keys(s.sets).length) console.log(`--set ${JSON.stringify(s.sets)}`);
  console.log(`${s.timing.seconds.toFixed(1)} s with ${s.timing.workers} worker${s.timing.workers === 1 ? '' : 's'}`);
}
