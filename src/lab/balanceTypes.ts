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
import type { AiDecision, BattleState, Command, DeathMode, DefeatDef, Difficulty, GameEvent, ObjectiveDef, SideObjectiveDef, SimBattleStyle, Team } from '../core';

// ---------------------------------------------------------------------------------------------------------------------------------
// Overrides: change any content YAML for one experiment cell
// ---------------------------------------------------------------------------------------------------------------------------------

/** What an override does to the value it addresses. */
export type OverrideOp =
  /** replace the value (`=`) */
  | 'set'
  /** number += value (`+=`) */
  | 'add'
  /** number -= value (`-=`) */
  | 'sub'
  /** number *= value (`*=`), the result is rounded to 4 decimals */
  | 'mul'
  /** push value onto the list the path addresses (`<<`) */
  | 'append'
  /** remove the list element the path addresses (`$remove`, e.g. `units[id=h9]$remove`) */
  | 'remove';

/**
 * One change of one content file. String form (what specs and `--set` use): `file#path op value`, e.g.
 *   `core/balance#experience.killBase=38`          (a balance.yaml value; `--set path=value` without `file#` means this file)
 *   `acts/act1/maps/m1_1#units[id=h9].level=2`      (file name may be a unique prefix: m1_1 → m1_1_steckbriefe.yaml)
 *   `core/classes#soldier.base.hp+=3`               (a root list is addressed by the `id` of its elements)
 *   `acts/act1/maps/m1_1#reinforcements[0].units[1]$remove`
 * Path syntax: dot-separated keys; `[n]` list index; `[key=value]` the list element whose `key` equals value (string compare).
 */
export interface Override {
  /** content file relative to `content/`, with or without `.yaml`; a unique prefix or bare map file name also resolves */
  file: string;
  /** path inside the document; must exist (a typo is an error), except for `append` which needs an existing list */
  path: string;
  op: OverrideOp;
  /** YAML value of the string form; ignored for `remove` */
  value?: unknown;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Army sources
// ---------------------------------------------------------------------------------------------------------------------------------

/** Which units an army patch touches: all roster units, a list of unit ids, the n strongest/weakest (effective level), or a class. */
export type UnitSelector = 'all' | string[] | { top: number } | { bottom: number } | { class: string };

/** Equipment places of a unit. */
export type PatchSlot = 'mainHand' | 'offHand' | 'head' | 'body' | 'accessory1' | 'accessory2';

/**
 * One operation on the synthetic army (army source `synthetic`, applied in order after the roster is levelled). Every id is checked
 * against the content; an unknown id, a unit that cannot hold the item and similar are errors, never silently skipped.
 */
export type ArmyPatch =
  /** raise units to `level` with the game's own level-up dice (seeded by the run seed); never lowers a unit */
  | { op: 'level'; units?: UnitSelector; level: number }
  /** promote to a pro class: `a`/`b` = first/last of the role's promotion targets, or a class id; resets level to 1 as the game does */
  | { op: 'promote'; units?: UnitSelector; path: 'a' | 'b' | string }
  /** the second pro path learned in the academy (class id of the other path) */
  | { op: 'secondPath'; units?: UnitSelector; classId: string }
  /** put an item (new instance, optional upgrade level, affixes, runes) into a slot; replaces what is there */
  | { op: 'equip'; units?: UnitSelector; item: string; slot?: PatchSlot; upgrade?: number; affixes?: string[]; runes?: Array<string | null> }
  /** set the forge level (0-5) of the item in `slot` (weapon, armor or shield) */
  | { op: 'upgrade'; units?: UnitSelector; slot: PatchSlot; level: number }
  /** put runes into the rune slots of the item in `slot` (checked with `runeSlotCount` and `runeFits`) */
  | { op: 'rune'; units?: UnitSelector; slot: PatchSlot; runes: Array<string | null> }
  /** set the affixes of the item in `slot` */
  | { op: 'affix'; units?: UnitSelector; slot: PatchSlot; affixes: string[] }
  /** master a skill and/or put it in the loadout (`as`, default both); loadout size is checked */
  | { op: 'skill'; units?: UnitSelector; skill: string; as?: 'mastered' | 'loadout' | 'both' }
  /** mercenary traits of `traits.yaml` */
  | { op: 'trait'; units?: UnitSelector; traits: string[] }
  /** the heritage lesson of the memorial hall (a `source: heritage` skill) */
  | { op: 'heritage'; units?: UnitSelector; skill: string }
  /** support rank of a pair (key = both unit ids sorted and joined with `|` as the game's `pairKey` does, e.g. `avatar|lucan`; `_` is accepted too) */
  | { op: 'support'; pair: string; rank: 'C' | 'B' | 'A' | 'S' }
  /** build a home room up to `level` (no cost, no requirements) */
  | { op: 'room'; room: string; level: number }
  /** ember sparks (promotion seals) in the convoy */
  | { op: 'sparks'; count: number }
  /** a consumable: in the bag of the given units, or in the convoy when `units` is omitted */
  | { op: 'consumable'; units?: UnitSelector; item: string; count?: number }
  | { op: 'gold'; amount: number }
  | { op: 'material'; id: string; count: number }
  /** a scar of the act's scar list on units */
  | { op: 'scar'; units?: UnitSelector; scar: string }
  /** grudge (0-3) of an enemy lieutenant against the company, makes him level and equip accordingly */
  | { op: 'grudge'; lieutenant: string; grudge: number }
  /** who goes into the battle: roster order (the engine default), the strongest/weakest first, or an explicit list first; `max` caps the party */
  | { op: 'deploy'; strategy?: 'roster' | 'strongest' | 'weakest'; units?: string[]; max?: number };

/**
 * Where the player's army of a cell comes from.
 * - `chain`: play the missions before the node with the player's battle style (today's `pnpm sim`; no home heuristic, army only grows by EP)
 * - `fresh`: the roster at the node without having played (level 1 in act 1, position level in later acts)
 * - `synthetic`: everyone who joined before the node, levelled to `level`, optionally promoted, gear tiers, plus `patch` operations
 * - `campaign`: the army a simulated player of `profile` really has before the node (campaign sim with home heuristic)
 * `label` shows in the cell label; a default is derived from the fields.
 */
export type ArmySource =
  | { kind: 'chain'; chainDifficulty?: Difficulty; label?: string }
  | { kind: 'fresh'; label?: string }
  | {
      kind: 'synthetic';
      /** a number = that level for everyone; `expectedOffset` = the node's expected level (act 1 `expectedLevel`, act 2 position P) + offset */
      level: number | { expectedOffset: number };
      /** forge level of the main-hand weapon / of every armor piece (head, body, offHand) */
      gear?: { weaponUpgrade?: number; armorUpgrade?: number };
      /** promote every unit that reached `levels.promoteFrom` (before `patch`) */
      promote?: 'a' | 'b';
      patch?: ArmyPatch[];
      label?: string;
    }
  | {
      kind: 'campaign';
      /** key of `simulation.profiles`, plays battles AND the home; `$player` in a matrix = the player's profile */
      profile: string;
      /** difficulty the campaign before the node is played on (default: the cell's difficulty) */
      difficulty?: Difficulty;
      /** `expected` skips the earlier acts (default for acts above 1), `chained` plays them */
      start?: 'chained' | 'expected';
      label?: string;
    };

// ---------------------------------------------------------------------------------------------------------------------------------
// Experiment spec
// ---------------------------------------------------------------------------------------------------------------------------------

/** The simulated player of a cell: a battle style of `simulation.profiles` and/or single style fields; `label` shows in the cell label. */
export interface PlayerSpec {
  label: string;
  /** key of `simulation.profiles` (its battle part); none = standard */
  profile?: string;
  /** fields that replace the profile's battle style (e.g. `{ healBelow: 70 }`) */
  style?: Partial<SimBattleStyle>;
}

/** One experiment cell: one mission under one set of conditions, played `runs` times with the seeds `seed + run`. */
export interface CellSpec {
  /** map id or campaign node id (any act) */
  node: string;
  /** difficulty of the target battle */
  difficulty: Difficulty;
  /** death mode of the campaign (default `standard`) */
  death?: DeathMode;
  player: PlayerSpec;
  army: ArmySource;
  /** content changes for this cell only (the experiment's global overrides come first) */
  overrides?: Override[];
  /** name of the override set the cell came from (label part) */
  overrideLabel?: string;
  /** campaign flags set before the battle, `name` or `name=value` as `pnpm sim --flag` */
  flags?: string[];
  /** companions removed from the roster before the battle */
  leave?: string[];
  /** every unit of the promotion level promotes to path a/b before the battle (as `pnpm sim --promote`) */
  promote?: 'a' | 'b';
  /** label for tables; derived from the fields when missing (`node/difficulty/player/army[/overrides]`) */
  label?: string;
}

/** An override set of a matrix axis. */
export interface OverrideSet {
  label: string;
  overrides: Array<Override | string>;
}

/**
 * The compact form: every axis is a list, the cells are the product in the order nodes × difficulties × players × armies × overrideSets
 * (nodes slowest). A player may be a profile name; an army may carry the profile `$player`.
 */
export interface MatrixSpec {
  nodes: string[];
  difficulties: Difficulty[];
  players: Array<string | PlayerSpec>;
  armies: ArmySource[];
  overrideSets?: OverrideSet[];
  /** applied to every cell of the matrix */
  death?: DeathMode;
  flags?: string[];
  leave?: string[];
  promote?: 'a' | 'b';
}

/** What a spec file (YAML/JSON) holds: `cells` and/or `matrix`. */
export interface ExperimentInput {
  id: string;
  title: string;
  note?: string;
  /** first seed; run r of every cell uses `seed + r`, so all cells see the same seeds (paired comparison) */
  seed: number;
  runs: number;
  /** content changes for the whole experiment (before cell overrides) */
  overrides?: Array<Override | string>;
  matrix?: MatrixSpec;
  cells?: CellSpec[];
}

/** The resolved experiment: `cells` expanded (matrix cells first, then explicit ones), overrides normalised to objects, global overrides merged into every cell. */
export interface ExperimentSpec {
  id: string;
  title: string;
  note?: string;
  seed: number;
  runs: number;
  cells: CellSpec[];
}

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
  /** player unit ids down or dead at the end */
  fallen: string[];
  /** units of the defeat objectives that were lost */
  lost: string[];
  /** a unit of the map's defeat objectives (the lords) fell to 0 HP at some time of the battle's end state */
  lordDown: boolean;
  /** side objective id → fulfilled (only counts on victory) */
  side: Record<string, boolean>;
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
  /** wins / arrived (0 without arrivals) */
  winRate: number;
  /** Wilson 95 % interval of `winRate` over the arrived runs: [low, high] */
  winCI: [number, number];
  /** mean downs per arrived run */
  downsAvg: number;
  /** share of arrived runs in which a lord (defeat-objective unit) ended down or dead */
  lordDownRate: number;
  /** share of arrived runs that hit the turn/command limit without outcome */
  timeoutRate: number;
  /** rounds of the won runs */
  turns: TurnStats;
  /** side objective id → share of arrived runs that fulfilled it */
  side: Record<string, number>;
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
   * `simulation.levelTolerance`).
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
  | { type: 'result'; file: string; id: string };

/** An index entry for `pnpm balance list` / the UI's experiment list. */
export interface ExperimentIndexEntry {
  id: string;
  title: string;
  cells: number;
  runs: number;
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
  turn: number;
  /** frame in which it happened */
  frame: number;
  /** attacker uid of the last damage, or absent for burn, fire and traps */
  by?: string;
  /** name of the attacker, German */
  byName?: string;
  /** `strike`, `burn`, `fire`, `item`, `trap`, or `bleed` (bled out) */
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
