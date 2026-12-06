/** Map definitions as the rules core sees them: terrain, units, objects, objectives, triggers, reinforcements, maps and haunts. */
import type { Difficulty, ItemRef, MoveType, Pos, SupportRank, Team, Season, TimeOfDay, WeaponType, Weather } from './defs';
import type { Condition } from './storyDefs';

export type TerrainSurface = 'grass' | 'dirt' | 'road' | 'sand' | 'ash' | 'stone' | 'riverbed' | 'peat' | 'vault';
/** Colour of a water plane: the clear river, the murky shallow mire, the dark deep creek of a moor. */
export type TerrainWaterLook = 'clear' | 'mire' | 'creek';
export type TerrainCliff = 'earth' | 'rock' | 'wall';
/** What leads from a tile up to the neighbouring tile one level higher (GDD, height levels). A ladder is no terrain: see `LadderDef`. */
export type TerrainConnector = 'ramp' | 'stairs';
/** Compass direction on the map (north = y - 1). */
export type MapDir = 'n' | 'e' | 's' | 'w';
/**
 * A ladder leaning against the wall face between tile `at` and its neighbour `up`, one level higher (fix 2026-11-08). The tile
 * keeps its own terrain, everyone may stand on it and pass it; only the climb across that edge needs `balance.elevation.climb`.
 */
export interface LadderDef {
  at: Pos;
  up: MapDir;
}

export interface TerrainDef {
  id: string;
  def: number;
  avoid: number;
  heal: number;
  flammable: boolean;
  /** movement cost per move type; null = impassable */
  cost: Record<MoveType, number | null>;
  /** ground layer used by the renderer's dual-grid composition */
  ground: string;
  /** optional prop drawn on top (tree, house, …) */
  prop?: string;
  /** 3D board (render only, concept/01-decisions.md D3/D6): top height in tiles, ground texture, side wall, water plane */
  height: number;
  surface: TerrainSurface;
  cliff: TerrainCliff;
  water: boolean;
  waterLook: TerrainWaterLook;
  seizable?: boolean;
  visitable?: boolean;
  /** height level as a rule (0 field; 1 wall walk, terrace; 2 tower, crag); a map can raise single tiles with `levels` */
  level: number;
  /** the tile links to the one neighbour a level above it; who may use it says `cost` */
  connector?: TerrainConnector;
  /** the tile is a closed passage: its object opens it (key, lever, trigger) and the terrain turns into this one */
  opensTo?: string;
  /** render only: how far above `height` a unit stands (half way up a ramp or stairs) */
  stand: number;
  /** kept only so battles saved before it went still load (the ladder tile, fix 2026-11-08); no map may use it */
  legacy?: boolean;
}

export type Area = { rect: [number, number, number, number] } | { tiles: Pos[] };

export interface MapUnitDef {
  id?: string;
  char?: string;
  team: Team;
  class: string;
  /** fixed level; a unit with `levelOffset` gets it at battle time (story 11.2) */
  level?: number;
  /** story 11.2: level = the battle's position level (`BattleState.positionLevel`) + this; maps of an act with `positionLevel` only */
  levelOffset?: number;
  at: Pos;
  boss?: boolean;
  /** lieutenant id (Epic 3): flees at 0 HP and counts like a boss for EP */
  lieutenant?: string;
  nameKey?: string;
  sprite?: string;
  portrait?: string;
  items: ItemRef[];
  drops?: number[];
  ai?: AiDef;
  quote?: string;
  recruit?: { by: string[] | 'any'; dialogue?: string };
  ignoreForRout?: boolean;
  /** no foe ever targets this unit (children in the camp of mission 1-5, Story 9.6): not by the AI, not by attacks or damaging items */
  untargetable?: boolean;
  /** a guest (story 11.10, team `other` only): led by the AI, never joins the company after the mission unless talked over */
  guest?: boolean;
  /** unit only appears on these difficulties (default: all) */
  difficulty?: Difficulty[];
  /**
   * unit only appears when all these conditions hold against the campaign at the creation of the battle (story 9.5; only
   * for the line-up `units` of a map, not for reinforcements, trigger spawns or lieutenants)
   */
  requires?: Condition[];
}

export interface AiDef {
  profile: 'aggressive' | 'hold' | 'guard' | 'trigger' | 'hunt' | 'raider' | 'flee' | 'support' | 'follow';
  radius?: number;
  then?: AiDef['profile'];
  /** `trigger` on `defend`/`survive`: the round the unit wakes by itself (default: `ai.sleeperWakePercent` of the mission's rounds) */
  wakeTurn?: number;
  target?: string;
  area?: Area;
  /** target preference: the unit attacks and approaches only units of this team while any of them is active on the map (fix 1-3: Morra spares the guest Liora) */
  prefer?: Team;
}

export interface MapObjectDef {
  id: string;
  type: 'village' | 'chest' | 'door' | 'lever' | 'ballista';
  at: Pos;
  reward?: Reward;
  contents?: Reward;
  links?: string[];
}

export interface Reward {
  gold?: number;
  item?: ItemRef;
  material?: Record<string, number>;
  recruit?: string;
  dialogue?: string;
  /** chronicle page found with it (story 9.11); it reaches the campaign as the effect `{ chronicle }` when the mission is won */
  chronicle?: string;
}

export type ObjectiveDef =
  | { type: 'rout' }
  | { type: 'boss'; unit: string }
  | { type: 'reach'; unit?: string; area: Area }
  | { type: 'seize'; area: Area }
  | { type: 'defend'; unit: string; turns: number }
  /** story 11.8: with `then` the goal changes to that escape after round `turns` (or a trigger `advance_objective`) instead of being won */
  | { type: 'survive'; turns: number; then?: EscapeObjectiveDef }
  | EscapeObjectiveDef
  /** story 4.8: the third-party NPC `unit` (AI profile `follow`) walks into `area` and leaves the map there; it joins the company after the mission unless `join` is false. Its fall loses the mission. */
  | { type: 'escort'; unit: string; area: Area; join?: boolean }
  /** story 4.8: every chest of `chests` (object ids) is open within `turns` rounds (won up to the last player phase of round `turns`, lost at the start of the next) */
  | { type: 'treasure'; chests: string[]; turns: number };

/** `min`: how many units must escape (default 1); `must` (story 11.8): these units must have left the map (escaped or carried off) too */
export interface EscapeObjectiveDef {
  type: 'escape';
  area: Area;
  min?: number;
  must?: string[];
}

export type DefeatDef = { type: 'unit_dies'; unit: string } | { type: 'turn_limit'; turns: number };

export interface SideObjectiveDef {
  id: string;
  type: 'visit_villages' | 'no_downs' | 'turn_limit' | 'kill_with' | 'recruit' | 'open_chests' | 'protect_npc';
  turns?: number;
  unit?: string;
  weaponType?: WeaponType;
  reward: Reward;
}

export type TriggerWhen =
  | { type: 'turn_start'; turn: number; phase: Team }
  | { type: 'unit_enters'; team?: Team; unit?: string; area: Area }
  | { type: 'unit_dies'; unit: string }
  | { type: 'object_destroyed'; object: string }
  | { type: 'object_activated'; object: string }
  | { type: 'talked'; unit: string }
  | { type: 'hp_below'; unit: string; percent: number }
  /** story 11.8: the goal has just changed to its second phase (`then` of the victory goal) */
  | { type: 'objective_changed' };

export type TriggerAction =
  /** `onBoard`: plays only while this unit still stands on the map (a lieutenant's call must not come from one who has left) */
  | { action: 'dialogue'; id: string; onBoard?: string }
  /** `area`: the new goal area of the units (the way out of `flee`); without it they keep theirs */
  | { action: 'set_ai'; units: string[]; profile: AiDef['profile']; area?: Area }
  | { action: 'spawn'; units: MapUnitDef[] }
  | { action: 'set_flag'; flag: string }
  /** the map changes by an event (a wall falls, a gate shuts): `level` sets the height level of the tiles, without it they take their terrain's */
  /** `warn` (story 11.10): the tiles are marked and a line shows from the round before (`true`: the general line, else its locale key) */
  | { action: 'set_terrain'; area: Area; terrain: string; level?: number; warn?: true | string }
  /**
   * story 11.15: the flammable tiles of the area catch fire now, as by a fire spell (`igniteTile`: burning for `burningDuration`, then ash);
   * a fixed, announced fire front is a row of these triggers. No dice: only the spread at the round start rolls (seeded). `warn` as for `set_terrain`.
   */
  | { action: 'ignite'; area: Area; warn?: true | string }
  /** story 11.8: the victory goal changes to its second phase now (nothing on a map without `then` or once changed) */
  | { action: 'advance_objective' };

export interface TriggerDef {
  id: string;
  once?: boolean;
  when: TriggerWhen;
  then: TriggerAction[];
  /** the trigger fires only on these difficulties (absent: on all) */
  difficulty?: Difficulty[];
}

export interface ReinforcementDef {
  turn: number;
  phase: Team;
  announce?: boolean;
  /** the wave stays away when this battle flag is set by then */
  unlessFlag?: string;
  /** the wave comes only on these difficulties (absent: on all) */
  difficulty?: Difficulty[];
  units: MapUnitDef[];
}

export interface ObjectiveTuning {
  /** replaces `turns` of a `defend`, `survive` or `treasure` goal */
  victoryTurns?: number;
  /** round limit: replaces the `turn_limit` defeat or adds one (the battle is lost when the round is over without victory) */
  deadline?: number;
  /** HP of the protected unit (`defend`/`escort` unit, `unit_dies` unit) in percent of its own; the units the map places with that id */
  targetHpPercent?: number;
  /** replaces `turns` of the `turn_limit` side objectives named here (id to round count), so a side objective can stay tight under a hard deadline without easing the other difficulties */
  sideTurns?: Record<string, number>;
}

export interface MapDef {
  id: string;
  /** act of the content folder the map lives in (`acts/actN/maps/`, set by the loader); picks the board's season */
  act: number;
  nameKey: string;
  size: [number, number];
  fog: boolean;
  /** tutorial map: downed player units never bleed out or die (except those whose death loses the battle); see `deathless` */
  noDeath?: boolean;
  /** lieutenants' level: `company` (default, story 3.4) or `position` = P + their `levelOffset` (story 11.27) */
  lieutenantLevel?: 'company' | 'position';
  /** false: the difficulty's `enemyLevelBonus` does not apply on this map (Produktinhaber 2026-11-21, act 2 finale) */
  enemyLevelBonus?: false;
  /** calibration scalar of the mission per difficulty: `levelOffset` on top of the enemy level, `statPercent` on top of the difficulty's `enemyStatPercent` */
  enemyTuning?: Partial<Record<'easy' | 'normal' | 'hard', { levelOffset?: number; statPercent?: number }>>;
  /** pressure of the objective per difficulty (2026-12-05): round count of defend/survive/treasure, round limit, HP of the protected unit in percent */
  objectiveTuning?: Partial<Record<Difficulty, ObjectiveTuning>>;
  legend: Record<string, string>;
  terrain: string;
  /** tiles standing a level other than their terrain's (a stairs on the wall walk, a terrace of ordinary ground) */
  levels?: Array<{ level: number; area: Area }>;
  /** ladders against wall faces (fix 2026-11-08): the climb from `at` to its neighbour `up` */
  ladders?: LadderDef[];
  /** a place under a roof (render only): rock instead of wild land around the map, no bushes on the floor */
  interior?: boolean;
  /** story 15.15: season of the board (ground, trees, snow caps, light) when it differs from that of the act (N4 lies in act 2 with snow) */
  season?: Season;
  /** ambient light of the 3D board; with `timeOfDay` each field overrides the preset, without it a missing field is the plain default */
  ambient?: { color?: string; intensity?: number };
  lights?: Array<{ at: Pos; color: string; radius: number }>;
  /** directional light of the 3D board (render only, D7); compass bearing the light comes from, elevation above the horizon; each field alone may override the preset */
  sun?: { color?: string; intensity?: number; azimuthDeg?: number; elevationDeg?: number };
  /** story 8.6: light preset of the time of day (content/core/render.yaml look.timeOfDay); absent: the map's own light, exactly as before */
  timeOfDay?: TimeOfDay;
  /** story 8.6: weather (look.weather says which acts have which); absent = clear */
  weather?: Weather;
  objects: MapObjectDef[];
  initialEffects: Array<{ effect: 'burning'; tiles: Pos[]; turns: number }>;
  deploy: { max: number; forced: string[]; slots: Pos[] };
  units: MapUnitDef[];
  pairs: Array<{ a: string; b: string; rank: SupportRank }>;
  reinforcements: ReinforcementDef[];
  objectives: { victory: ObjectiveDef; defeat: DefeatDef[]; side: SideObjectiveDef[] };
  triggers: TriggerDef[];
  goldReward: number;
  /** haunt anchors (story 5.5, architecture §5.6): at most one per variant; maps without any are never haunted */
  haunts?: HauntAnchor[];
  /** never haunted (GDD log 2026-11-06): left for good (prologue), caved in (1-7) or home (1-6); it has no haunt anchors */
  noHaunts?: boolean;
  music?: string;
  devNote?: string;
  /**
   * model of a prop variant for single fields (`board.variants` of render.yaml names the allowed models), overriding the hash pick;
   * `face` turns the model's front (its south side as built) to that side, else the board's own turn (story 11.24)
   */
  propVariants?: Array<{ at: Pos; model: string; face?: Facing }>;
}

/** Sides a hand-placed prop can face (map `propVariants`, story 11.24). */
export const FACINGS = ['south', 'east', 'north', 'west'] as const;
export type Facing = (typeof FACINGS)[number];

/** The kinds of haunt (story 5.5): a repeat task on a known map against a lieutenant. */
export const HAUNT_VARIANTS = ['boss', 'rout', 'defend', 'escort', 'treasure'] as const;
export type HauntVariant = (typeof HAUNT_VARIANTS)[number];

/**
 * Where and how a map can be haunted (story 5.5, `haunts:` in the map file). `target.at` = tile of the lieutenant (boss, rout,
 * treasure), of the civilian (defend) or the civilian's start (escort). `deploy` and `enemySpawn` are areas; `max` = places
 * (default `deploy.max` of the map). `turns` is required for defend and treasure and optional for escort, `exit` and `chests`
 * belong to escort and treasure only.
 */
export interface HauntAnchor {
  variant: HauntVariant;
  target: { at: Pos };
  enemySpawn: Area;
  deploy: Area;
  max?: number;
  turns?: number;
  exit?: Area;
  chests?: Pos[];
}

/** One enemy type of a faction in a haunt pool (`acts/actN/haunts.yaml`): `share` is its part in percent, the shares of a faction add up to 100. */
export interface HauntEnemyType {
  class: string;
  sprite: string;
  nameKey: string;
  /** equipment tier of the act: the items the enemy carries */
  items: ItemRef[];
  share: number;
}

/** A treasure chest's content in a haunt: gold or an item (each chest takes one entry). */
export interface HauntChestLoot {
  gold?: number;
  item?: ItemRef;
}

/**
 * The enemies of the haunts of an act (story 5.5): a pool per faction of the act's lieutenants, the generic civilian for
 * defend and escort and the content of the chests of treasure. Starting values [C].
 */
export interface HauntPoolsDef {
  /** act of the file's folder (derived by the loader) */
  act: number;
  /** faction (`LieutenantDef.faction`) -> its enemy types */
  factions: Record<string, HauntEnemyType[]>;
  /** the person to defend or escort: a map unit of team `other` */
  civilian: { class: string; sprite?: string; portrait?: string; nameKey: string };
  chestLoot: HauntChestLoot[];
}

/**
 * One condition language for every "if" in content (architecture §5.3): an object with exactly one key.
 * A list of conditions means AND. Evaluation never changes anything (`campaign/conditions.ts`).
 */
