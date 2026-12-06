/**
 * Balancing lab (`pnpm balance`): the SPEC half of the data formats: content overrides, army sources, the experiment spec (cells,
 * matrix). Pure types, browser-safe. The result and record formats are in balanceTypes.ts, which re-exports this file: import from there.
 */
import type { DeathMode, Difficulty, SimBattleStyle } from '../core';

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
      /** a custom player's style fields over the profile's battle style; `$player` copies the player's `style` here, so the campaign that builds the army plays it too */
      style?: Partial<SimBattleStyle>;
      /**
       * Tries per mission the campaign before the node gives itself (first try plus restarts, default `CAMPAIGN_ATTEMPTS` = 4; the run
       * ends, and the node is not reached, when all fail). A higher cap lets practically every seed arrive with the army of a player who
       * retries until won. The value of the default is never stored (cache keys of existing experiments stay valid).
       */
      attempts?: number;
      /**
       * The simulated player plays the optional fights (haunts) of the home map between missions as its profile says (`home.haunts`,
       * `average`: about 60 %), so the army arrives stronger. Default off and then never stored (`false` is dropped like the default `attempts`).
       */
      haunts?: boolean;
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
  /** the matrix as the spec file had it (the axes in their input order); absent for specs with explicit cells only. A grid view reads its columns and rows here */
  matrix?: MatrixSpec;
  cells: CellSpec[];
}

/** The display value of each matrix axis of a cell, so a UI never has to split `CellResult.label`. */
export interface CellAxes {
  node: string;
  difficulty: Difficulty;
  /** `PlayerSpec.label` */
  player: string;
  /** `armyLabel` of the army source: its own label, else `chain`, `fresh`, `E+1`, `L5`, `campaign`... */
  army: string;
  /** `overrideLabel` of the override set; absent for cells without one */
  overrides?: string;
}
