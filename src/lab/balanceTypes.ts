/**
 * Balancing lab (`pnpm balance`): the data formats. This file is the CONTRACT between the experiment engine (tools/balance, Node)
 * and everything that reads its JSON (the later dev UI, `pnpm balance diff`). Pure types, browser-safe, no imports besides core types.
 *
 * Files the engine writes (all plain JSON, one object per file, under `.sim/lab/`):
 *   experiments/<id>.json        ExperimentResult (all cells of one experiment, `cells[i].runs` = the per-run rows)
 *   cache/<cellKey>.json         CellResult (the same object as in the experiment file; reused when nothing changed)
 *   cache/snap-<hash>.json       campaign snapshots of the army source `campaign` (internal, UI does not need them)
 *   records/<cellKey>-<seed>.json  BattleRecord: the protocol of one (cell, seed) re-run with a trace (`pnpm balance record`)
 *
 * Machine-readable progress (`--progress`): one JSON object per stdout line, `ProgressLine`.
 */
import type { AiDecision, BattleState, Command, DefeatDef, Difficulty, GameEvent, ObjectiveDef, SideObjectiveDef, Team } from '../core';
import type { CellAxes, CellSpec, ExperimentSpec } from './balanceSpecTypes';

export * from './balanceSpecTypes';

// ---------------------------------------------------------------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------------------------------------------------------------

/** One simulated battle of a cell (seed = `spec.seed + run`). Plain JSON. */
export interface RunRow {
  seed: number;
  run: number;
  /** `notArrived`: the army source could not bring the company to the node (a chained mission was lost, or the campaign sim never got there) */
  outcome: 'victory' | 'defeat' | 'timeout' | 'notArrived';
  defeatReason?: string;
  /** why autoplay stopped: outcome reached, turn limit (40) or command limit (2000); missing when not arrived */
  stopped?: 'outcome' | 'turnLimit' | 'commandLimit';
  turns: number;
  /** every fall to 0 HP (also those rescued later) */
  downs: number;
  /** player units that really died in the battle (a downed unit finished off by a foe; not those only down, not those rescued), review 2026-12-04; missing in rows cached before */
  deaths?: number;
  /** player unit ids down or dead at the end */
  fallen: string[];
  /** units of the defeat objectives that were lost */
  lost: string[];
  /** a unit of the map's defeat objectives (the lords, any team) fell to 0 HP at some time of the battle, also when it was rescued later */
  lordDown: boolean;
  /** a lord's last stand held in this battle (`lordLastStand`, event `lastStand`): the lord was one hit from falling, which `lordDown` does not count; missing in rows cached before */
  lastStand?: boolean;
  /** side objective id → fulfilled (only counts on victory) */
  side: Record<string, boolean>;
  /** only with the knob `sideObjectives`: per side objective pursued (`tried`) and the round it was given up as lost; absent in older files */
  sidePlan?: Record<string, { tried: boolean; lostAtTurn?: number }>;
  /** effective army level (mean of the strongest `simulation.armySize`) before the battle */
  armyLevel: number;
  /** summed unit power (see `UnitSummary.power`) of the units that went into the battle */
  armyPower: number;
  /** number of player units deployed */
  deployed: number;
  /** wall time of the battle itself in ms */
  ms: number;
}

/** Rounds of won runs: p10/p50/p90 (nearest rank) and `dist` rounds → number of won runs. */
export interface TurnStats {
  p10: number | null;
  p50: number | null;
  p90: number | null;
  dist: Record<string, number>;
}

export interface CellStats {
  /** runs scheduled */
  n: number;
  /** runs that reached the node */
  arrived: number;
  arrivalRate: number;
  /** wins / arrived (0 without arrivals): the FIRST try at the node with the arriving army (every run plays the node once, from the campaign's company before it; restarts of the campaign only decide who arrives) */
  winRate: number;
  /** Wilson 95 % interval of `winRate` over the arrived runs: [low, high] */
  winCI: [number, number];
  /** mean downs per arrived run */
  downsAvg: number;
  /** mean player deaths per arrived run (`RunRow.deaths`; the permanent losses a victory costs) */
  deathsAvg?: number;
  /** share of arrived runs in which a lord (defeat-objective unit, any team) fell to 0 HP at some time, also when rescued later */
  lordDownRate: number;
  /**
   * share of the won runs in which a lord went down anyway (rescued): the signal of `lordDown:high`. `lordDownRate` alone is no
   * signal on maps where a lord's fall ends the battle, there it equals the defeat rate.
   */
  lordDownSurvivedRate: number;
  /** share of arrived runs in which a lord's last stand held (it stays at 1 HP): the fall `lordDownRate` no longer shows; absent in results stored before */
  lastStandRate?: number;
  /** share of arrived runs that hit the turn/command limit without outcome */
  timeoutRate: number;
  /** rounds of the won runs */
  turns: TurnStats;
  /** side objective id → share of arrived runs that fulfilled it */
  side: Record<string, number>;
  /** only when run rows carry `sidePlan`: share of arrived runs that pursued the side objective; absent in older files */
  sideTried?: Record<string, number>;
  /** ... and share that gave it up as lost after pursuing it (before the end of the battle) */
  sideGaveUp?: Record<string, number>;
  /** `defeatReason` (or `timeout`) → runs, over the arrived runs that did not win */
  defeatReasons: Record<string, number>;
}

/** One unit of the player's army in a cell, from the first arrived run. */
export interface UnitSummary {
  id: string;
  classId: string;
  level: number;
  /** level + `experience.advancedLevelOffset` for pro classes */
  effectiveLevel: number;
  maxHp: number;
  /** maxHp + str + mag + skl + spd + lck + def + res of the effective stats (`computeStats`): a simple, comparable power figure */
  power: number;
  mainHand?: { def: string; upgrade: number };
  deployed: boolean;
}

export interface CellArmy {
  /** mean over the arrived runs of the effective army level before the battle */
  levelAvg: number;
  /** the node's expected level (act 1 `expectedLevel`, act 2 position P) */
  expectedLevel: number;
  /** mean summed power of the deployed units */
  powerAvg: number;
  deployedAvg: number;
  /** the roster of the first arrived run (representative; the other runs differ by dice) */
  units: UnitSummary[];
}

export interface EnemyUnitSummary {
  id: string;
  classId: string;
  level: number;
  power: number;
  boss?: boolean;
  lieutenant?: string;
}

export interface CellEnemy {
  /** enemy units on the board at the start (this difficulty) */
  count: number;
  levelAvg: number;
  /** summed power of those units */
  power: number;
  /** units that arrive later (reinforcement waves and trigger spawns of this difficulty) */
  reinforcements: { count: number; levelAvg: number; power: number; waves: Array<{ turn?: number; count: number; source: 'reinforcement' | 'trigger' }> };
  /** map units by the `difficulty` tag they carry: `all` (no tag) or e.g. `normal+hard`; counts units and reinforcements of ALL difficulties */
  byDifficultyTag: Record<string, number>;
  units: EnemyUnitSummary[];
  /** lieutenants scale with the army: this summary is made against a fresh roster, see `army.levelAvg` for the real one */
  note?: string;
}

export type VerdictStatus = 'ok' | 'tooHard' | 'tooEasy' | 'noData';

export interface CellVerdict {
  /** the corridor of `balance.yaml` `simulation.corridors[difficulty]`; `downsChecked` is false for `simulation.winOnly` nodes */
  corridor: { winMin?: number; winMax?: number; downsMin?: number; downsMax?: number; downsChecked: boolean };
  status: VerdictStatus;
  /**
   * Machine-readable findings: `win:low`, `win:high`, `downs:low`, `downs:high`, `lordDown:high`, `timeouts`, `arrival:low`,
   * `win:uncertain` (the Wilson interval crosses a corridor bound), `level:low|high` (army level off the expected level by more than
   * `simulation.levelTolerance`), `level:aboveCap` (a synthetic army asked for more than the act's level cap and was clamped to it),
   * `level:belowUnit` (a synthetic army asked for less than a unit of the company already has).
   */
  flags: string[];
}

export interface CellResult {
  /** cache key: hash of content, engine, overrides, the cell spec without label, seed and runs */
  key: string;
  /** hash of the cell spec alone (without label): same cell in two experiments has the same specKey */
  specKey: string;
  spec: CellSpec;
  /** the label the table shows (`spec.label` or the derived one) */
  label: string;
  /** the axis values of the cell (see `CellAxes`); filled from the spec, also for cells read from an older cache */
  axes: CellAxes;
  runs: RunRow[];
  stats: CellStats;
  army: CellArmy;
  enemy: CellEnemy;
  verdict: CellVerdict;
  /** summed time of the battles of the cell in ms (as simulated, also when the cell came from the cache) */
  ms: number;
  /** true when this result was read from the cache instead of simulated */
  cached?: boolean;
}

export interface ExperimentResult {
  spec: ExperimentSpec;
  /** hash of all content/ files (before overrides) */
  contentHash: string;
  /** hash of the engine code (src/core, src/content, tools/sim*, tools/balance): results of another engine are not reused */
  engineHash: string;
  /** hash of the experiment's overrides of all cells */
  overridesHash: string;
  startedAt: string;
  finishedAt: string;
  cells: CellResult[];
}

/** `--progress`: one of these per stdout line. */
export type ProgressLine =
  | {
      type: 'progress';
      /** tasks finished / tasks in all (a task is one battle, one campaign snapshot or one enemy summary); cells served from the cache have none */
      done: number;
      total: number;
      /** cells finished / cells in the experiment */
      cellsDone: number;
      cellsTotal: number;
      /** label of the cell the finished task belongs to (`snapshot …` for a campaign snapshot shared by several cells) */
      cell: string;
      /** `cached`: the cell was served from the cache; `done`: the last task of the cell finished */
      phase: 'snapshot' | 'enemy' | 'run' | 'cached' | 'done';
    }
  | { type: 'result'; file: string; id: string }
  /** the run failed (bad spec, bad override, a crashed worker); the process exits with 1 right after */
  | { type: 'error'; message: string };

/** An index entry for `pnpm balance list` / the UI's experiment list. */
export interface ExperimentIndexEntry {
  id: string;
  title: string;
  cells: number;
  runs: number;
  /** the campaign armies of the experiment do not retry a lost mission 4 times (the default) but this often (the highest value) */
  attempts?: number;
  /** a campaign army of the experiment plays haunts between the missions */
  haunts?: boolean;
  startedAt: string;
  finishedAt: string;
  file: string;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Battle record: one (cell, seed) re-run with a trace, readable step by step
// ---------------------------------------------------------------------------------------------------------------------------------

/**
 * One terrain kind of the map's legend. The numbers are the rules' own (`content/core/terrain.yaml`), shown as the board shows them.
 * `cost` is per move type (`foot`, `armored`, `mounted`, `flier`, `monster`); `null` = impassable.
 */
export interface RecordTerrain {
  id: string;
  /** German name (locale `terrain.<id>`; the id when the locale has none) */
  name: string;
  /** defence bonus of the unit standing there */
  defence: number;
  /** avoid bonus */
  avoid: number;
  /** HP healed per own phase */
  heal: number;
  cost: Record<string, number | null>;
}

/** A door, lever, chest, village or ballista (state `closed` | `open` | `visited` | `razed`). */
export interface RecordObject {
  id: string;
  type: 'village' | 'chest' | 'door' | 'lever' | 'ballista';
  at: [number, number];
  state: 'closed' | 'open' | 'visited' | 'razed';
}

/** The map as the battle starts. Terrain changes during the battle (fire, rock walls, doors) are listed per frame (`Frame.tiles`). */
export interface RecordMap {
  id: string;
  /** German map name */
  name: string;
  width: number;
  height: number;
  /** terrain kinds used at the start or at any later frame; `tiles` and `Frame.tiles` index into it */
  legend: RecordTerrain[];
  /** `width * height` indices into `legend`, row-major (`tiles[y * width + x]`) */
  tiles: number[];
  objects: RecordObject[];
  objectives: {
    /** the rules' own definitions (`MapDef.objectives`), for a viewer that wants the exact values */
    victory: ObjectiveDef;
    defeat: DefeatDef[];
    side: SideObjectiveDef[];
    /** the same as one German line each (victory first, then each defeat condition, then the side objectives; `side[i]` has the id) */
    text: { victory: string; defeat: string[]; side: Array<{ id: string; text: string }> };
  };
}

/** Who stood on the map in this battle (including units that arrive later by reinforcement, trigger or recruiting). */
export interface RecordUnit {
  /** unique within the battle; the key of every event, command, decision and `FrameUnit` */
  uid: string;
  /** the unit's id in the roster or the map file (`h3`, `lucan`); not unique for generic units of several waves */
  id: string;
  /** display name: the unit's own name or the locale name; generic units add their id (`Bandit h3`) */
  name: string;
  classId: string;
  /** German class name */
  className: string;
  team: Team;
  /** level at the start (or when it arrived) */
  level: number;
  boss?: boolean;
  lieutenant?: string;
  /** the player's own units were `fromRoster`: members of the company before the battle */
  fromRoster: boolean;
  /** max HP when it first appeared (later values are in the frames) */
  maxHp: number;
  /** index of the first frame the unit is on the map in (0 = from the start) */
  firstFrame: number;
}

/**
 * Snapshot of one unit after a frame: `[uid, x, y, hp, maxHp, flags]`.
 * `x`, `y` are `-1` when the unit is not on the map (carried off, escaped, dead and removed, not yet arrived).
 * `flags` (any of): `downed`, `dead`, `fled`, `escaped`, `rescued`, `retreated`, `acted` (used its action this phase), `burning`, `wet`, `slowed`, `boss`.
 */
export type FrameUnit = [uid: string, x: number, y: number, hp: number, maxHp: number, flags: string[]];

/**
 * One step of the protocol. A player command is one frame. The enemy phase (`endPhase`) is split into one frame per acting foe
 * (`aiTurn` events) and per phase change; `sub` counts them (0 = the first frame of the command). `frames[0]` is the start
 * (`commandIndex` -1, the opening events of the battle).
 *
 * Snapshots of the sub-frames of an `endPhase` are derived from the events (position, HP, downed, dead, gone); the last frame of
 * every command is the exact state after it.
 */
export interface Frame {
  /** position in `BattleRecord.frames` */
  index: number;
  /** index in `battle.commands`; -1 for the start frame */
  commandIndex: number;
  /** 0 for the first (or only) frame of the command, then 1, 2, ... for the following foes of an `endPhase` */
  sub: number;
  /** the command; only on the frame with `sub` 0 */
  command?: Command;
  /** round at the end of the frame */
  turn: number;
  /** the phase this frame happens in (`player`, `enemy`, or `other` for third parties) */
  team: Team;
  /** uid of the unit that acts (the commanding unit, or the foe of an `aiTurn`) */
  actor?: string;
  /** protocol lines, German: first the command or the actor, then what happened (indented with two spaces per level) */
  text: string[];
  /** why the player AI chose this command (`sub` 0 of player commands only; score parts are in `AiDecision.parts`) */
  decision?: AiDecision;
  /** the events of this frame (the command's events, cut at the foes' turns for an `endPhase`) */
  events: GameEvent[];
  /** all units that are or were on the map, after the frame */
  units: FrameUnit[];
  /** terrain changed by this frame: `[x, y, legend index]` */
  tiles?: Array<[number, number, number]>;
  /** objects whose state changed in this frame (doors, levers, chests, villages) */
  objects?: Array<{ id: string; state: RecordObject['state'] }>;
  /** side objectives whose state changed (`objective` events): `done` true = fulfilled, false = lost again */
  objectives?: Array<{ id: string; done: boolean }>;
}

/** How a unit's battle went. All numbers are over the whole battle, from the events. */
export interface UnitBattleSummary {
  uid: string;
  name: string;
  team: Team;
  classId: string;
  /** damage by blows (hit strikes, counters included) */
  damageDealt: number;
  /** damage taken from blows, burning, fire, traps and items */
  damageTaken: number;
  /** damage taken per source: the attacker's uid, or `burn`, `fire`, `item`, `trap` */
  takenFrom: Record<string, number>;
  healingDone: number;
  healingReceived: number;
  /** foes felled by this unit's blows (last blow before the down or death) */
  kills: number;
  /** how often this unit went down (`downed`) or died without being downed */
  downs: number;
  /** round the unit came on the map (1 for the start) */
  fromTurn: number;
  /** round of its last turn on the map (the round it fell or left, else the last round of the battle) */
  untilTurn: number;
  /** `downed` / `died` / `fled` / `escaped` / `retreated` / `rescued` when the unit left the fight, else absent */
  fate?: string;
}

/** A unit of the player's side that went down or died: who, when and by what. */
export interface RecordLoss {
  uid: string;
  name: string;
  /** `downed` (can still be saved or bleeds out) or `died` */
  kind: 'downed' | 'died';
  /** `died` of a unit that was down before (it has its own `downed` loss): a count of units out takes the `downed` entry and skips this one */
  afterDown?: boolean;
  turn: number;
  /** frame in which it happened */
  frame: number;
  /** attacker uid of the last damage, or absent for burn, fire and traps */
  by?: string;
  /** name of the attacker, German */
  byName?: string;
  /** `strike`, `burn`, `fire`, `item`, `trap`, or `bleed` (a downed unit that bled out with nothing hitting it after it went down; a foe finishing it off is `strike`) */
  cause: string;
  /** damage of the blow that did it */
  damage?: number;
  /** foes still on the map (not down, not gone) right after */
  foesAlive: number;
}

export interface RecordSummary {
  perUnit: UnitBattleSummary[];
  /** player units that went down or died, in order */
  losses: RecordLoss[];
  /** foes alive at the end (on the map, not down) */
  foesAliveAtEnd: number;
  /** player units alive and standing at the end */
  playersAliveAtEnd: number;
  /** damage dealt / taken per team over the battle */
  damage: { player: number; enemy: number };
}

/**
 * The protocol of one battle: `pnpm balance record`. File `.sim/lab/records/<cellKey>-<seed>.json`.
 *
 * `battle` has the shape the replay tools take (`pnpm journey --replay`, `checkBattle` of tools/reportCheck.ts): `start` is the
 * state after the opening phase began, `commands` the player commands in order (the enemy phase is the command `endPhase`).
 * The record reproduces the bulk run of the same cell and seed: `row` is equal to the `RunRow` of the experiment.
 */
export interface BattleRecord {
  format: 'hollow-crown-lab-record';
  version: 1;
  /** hash of the content YAMLs (before overrides) and of the engine code, as the cell cache keys have them */
  contentHash: string;
  engineHash: string;
  /** hash of the recorder code, the German sentences and these types: a stored record is only reused while it matches */
  recorderHash: string;
  /** the cell's cache key (file name prefix); equals `CellResult.key` when the cell comes from an experiment */
  cellKey: string;
  cell: CellSpec;
  seed: number;
  /** run index in the experiment (`seed - spec.seed`); 0 for a direct record */
  run: number;
  /** campaign node id and map id */
  node: string;
  mapId: string;
  difficulty: Difficulty;
  map: RecordMap;
  units: RecordUnit[];
  frames: Frame[];
  outcome: RunRow['outcome'];
  defeatReason?: string;
  stopped?: RunRow['stopped'];
  turns: number;
  /** the run row this re-run produced (equal to the bulk row except `ms`) */
  row: RunRow;
  summary: RecordSummary;
  battle: { start: BattleState; commands: Command[] };
}
