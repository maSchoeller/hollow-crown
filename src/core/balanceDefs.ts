/** The balance values (content/core/balance.yaml) as the rules core sees them. */
import type { Difficulty, MoveType, Rarity, StatusId, SupportRank } from './defs';
import type { TerrainConnector } from './mapDefs';
import type { TavernDef } from './storyDefs';

/** Battle behaviour of a simulated player (`simulation.profiles.*.battle`); the defaults are today's autoplay. */
export interface SimBattleStyle {
  /** drinks a healing item below this share of max HP, in % (50) */
  healBelow: number;
  /** below this share of max HP, in %, a unit plays safe: no threatened tiles, heavier threat penalty on attacks (60) */
  lowHp: number;
  /** factor on the threat penalty of attack plans (1) */
  dangerWeight: number;
  /** added to the threat a moving unit accepts (0; never for a unit that must survive) */
  dangerShift: number;
  /** threats a unit accepts for a village, a talk or a chest (2) */
  errandDanger: number;
  /** hunts every chest of the map, not only the chests of a treasure victory (false) */
  chests: boolean;
  /** share of decisions that take a worse option, drawn from an RNG of its own (0) */
  mistakes: number;
  /** how the player treats downed foes; left out = the difficulty's `aiFinishDowned` (today's coupling), set = for the player only */
  finishDowned?: 'never' | 'fallback' | 'prefer';
  /** extra penalty on threatened tiles when choosing attacks; left out = the difficulty's `aiDangerAware`, set = for the player only */
  dangerAware?: boolean;
  /** a unit with a usable staff heals hurt allies (false) */
  staves: boolean;
  /** staves heal only allies below this share of max HP, in % (70) */
  staffHealBelow: number;
  /** elementalists cast fire (area) instead of attacking when it pays (false) */
  spells: boolean;
  /** marksmen use `aim` (false) */
  aim: boolean;
  /** rally, command and cheer (false) */
  support: boolean;
  /** `pursue` after an attack that opens it, to a tile with less danger (false) */
  hitAndRun: boolean;
  /** throws damage items that kill outright and drinks cure items (false) */
  items: boolean;
  /** hands a healing potion to an adjacent hurt ally with a `trade` (false) */
  allyHeal: boolean;
  /** weight of the shared phase plan (activation order and focus target bonus), 0..1 (0) */
  focusFire: number;
  /** tile danger as the number of threatening foes, or the sum of their damage weights ('count') */
  dangerModel: 'count' | 'damage';
  /** weight of the terrain and chokepoint tie-break when only moving, 0..1 (0) */
  terrain: number;
  /** steers towards the side objectives of the map (false) */
  sideObjectives: boolean;
  /**
   * guards the units whose death loses the battle (defended ward, escort NPC, protected NPC; autoGuard.ts): 0 = off, 0.5 = kills or weakens
   * a foe that can hit them, 1 = plus keeps the units that hold the tile a foe would hit them from on it (posts), 1.5 = plus fills the free
   * attack tiles on them (blocks), 2 = the same with the wider reach of an optimizer (0)
   */
  guardWard: number;
}

/**
 * Global tuning of the simulated player's new abilities (`simulation.player`); sim-only values, not per profile.
 * Every number is a guess [ASSUMPTION] 2026-12-04, kalibrieren. See research/ai-realism-design.md §1.
 */
export interface SimPlayerTuning {
  /** plan score bonus for a hit on the phase's focus target at focusFire 1 */
  focusBonus: number;
  /** a foe counts as finishable when the units that reach it deal at least this share of its HP */
  focusFinishShare: number;
  /** `command`: the best follow-up plan of the refreshed ally must score at least this */
  commandMinScore: number;
  /** `rally`: unacted allies within the radius of the tile (the caster excluded) */
  rallyMinAllies: number;
  /** a damage item is thrown only when it deals at least this multiple of the target's HP */
  bombMinKill: number;
  /** damage model: a foe that deals this share of the unit's HP counts as 1 */
  dangerFoeShare: number;
  /** damage model: one foe never counts more than this */
  dangerFoeCap: number;
  /** damage model: nor less than this */
  dangerFoeFloor: number;
  /** damage model: a tile whose summed worst-case damage kills the unit counts at least this */
  lethalDanger: number;
  /** damage model, attack plans: a foe the attack kills with at least this chance no longer counts at the attack tile */
  lethalKillChance: number;
  /** terrain tie-break: score points per terrain point */
  terrainWeight: number;
  /** terrain tie-break: points per blocked neighbour tile (0..4) */
  chokeWeight: number;
  /** extra threat a unit accepts for a village, chest or talk while that side objective runs */
  sideDanger: number;
  /** extra caution while `no_downs` is still intact */
  noDowns: { lowHp: number; healBelow: number; dangerShift: number };
  /** rush when the turn is within `slack` of a `turn_limit` */
  turnLimit: { slack: number; dangerShift: number };
  /** tactics knobs: idle player phases in a row before the units accept more danger (one point per further phase) */
  stall: { rounds: number };
  /** `kill_with`: bonus for a plan with the right weapon on the boss, hold-back for another weapon */
  killWith: { bonus: number; hold: number; holdChance: number };
  /** errands beside a defended ward need every foe farther than this from the ward (tiles) */
  wardCalm: number;
  /** ... and this many other units of the company within `radius` tiles of the ward */
  wardCover: { radius: number; units: number };
  /** a village with a foe within this many tiles is left to the fight */
  villageFoeDist: number;
  /** `guardWard`: see autoGuard.ts; numbers in plan-score points, tiles and units */
  guard: SimGuardTuning;
}

export interface SimGuardTuning {
  /** plan score bonus for a hit that is part of a kill on a foe able to hit a guarded unit */
  killBonus: number;
  /** plan score bonus per full foe HP removed by a hit on such a foe that is not killed (weakening) */
  weakenBonus: number;
  /** guarded units looked after at once */
  maxGuarded: number;
  /** foes per guarded unit looked after at once (the weakest first) */
  maxThreats: number;
  /** foes farther than this from a guarded unit are not looked at (tiles) */
  foeRadius: number;
  /** own units farther than this from a guarded unit are never counted as holding a post (tiles) */
  postRadius: number;
  /** score taken from a plan that moves a post unit off its tile (other than a kill that removes the foe the tile kept out) */
  leaveCost: number;
  /** attack plans per unit that the kill search looks at (a performance cap, not a play value) */
  plansPerUnit: number;
  /** attackers a kill may use and attack tiles a block may fill: guardWard below 2 (the average player's numbers) and 2 (an optimizer) */
  reach: { average: { attackers: number; block: number }; optimizer: { attackers: number; block: number } };
}

/** Home behaviour of a simulated player (`simulation.profiles.*.home`); the defaults are today's home heuristic. */
export interface SimHomeStyle {
  /** chance that an open haunt is played on a day (1) */
  haunts: number;
  /** plays haunts also without `--haunts` (false) */
  hauntsAlways: boolean;
  /** share of the strongest units the heuristic buys a healing item for (1) */
  healItems: number;
  /** chance per camp visit that weapons are upgraded at all (1) */
  upgrades: number;
  /** promotes only this many levels after the earliest level that allows it (0) */
  promoteDelay: number;
  /** buys ember sparks (true) */
  sparks: boolean;
}

export interface SimProfile {
  battle: SimBattleStyle;
  home: SimHomeStyle;
}

export interface Balance {
  /** castle stages: upgrades needed for tier 1, 2, 3 (art direction §7) */
  castle: { tierAt: [number, number, number] };
  combat: {
    hitPerSkl: number;
    hitPerLckDivisor: number;
    avoidPerAs: number;
    critPerSklDivisor: number;
    critMultiplier: number;
    doubleAttackThreshold: number;
    effectiveMightMultiplier: number;
    twoRnHit: boolean;
  };
  triangle: { hit: number; damage: number; beats: Record<string, string> };
  element: {
    cycle: Record<string, string>;
    opposed: Array<[string, string]>;
    advantage: number;
    disadvantage: number;
    sameElement: number;
    maxBonusPercent: number;
    lightEffectiveVs: string[];
    darkBonusVs: string[];
    statusOf: Record<string, StatusId>;
    shieldRune: { factor: number; statusImmuneTier: number; terrainImmuneTier: number };
  };
  status: {
    durationRounds: number;
    burnPercentMaxHp: number;
    wetSpdPenalty: number;
    slowMovPenalty: number;
    knockbackBlockedDamage: number;
    rune2StatusChance: number;
    rune3StatusChance: number;
  };
  terrainEffects: {
    burningDuration: number;
    burningEnterDamage: number;
    burningSpreadChance: number;
    rockwallDuration: number;
    windFogClearRadius: number;
  };
  weight: { carryBonus: Record<MoveType, number>; movPenalty: Array<{ overload: number; mov: number }> };
  supports: {
    thresholds: Record<SupportRank, number>;
    adjacencyBonus: Record<SupportRank, { hit?: number; avoid?: number; crit?: number }>;
    adjacencyBonusCap: { hit: number; avoid: number };
    pointsAdjacentEnd: number;
    pointsTandemHealRescue: number;
    tandemMinRank: SupportRank;
    tandemDamagePercent: number;
    guardChance: Partial<Record<SupportRank, number>>;
    /** highest guard chance from supports and `guardNeighbors` together (Bollwerk, story 10.4) */
    guardMaxTotal: number;
    griefHitPenalty: number;
    /** story 10.11: how many missions new grief lasts, by healer level (index = level - 1): `griefMissions(data, c)` */
    griefMissionsByHealerLevel: number[];
    /** highest rank the campfire unlocks, by its level (index 0 = level 1) */
    campfireMaxRank: SupportRank[];
    /** fixed pairs of the season, and how many of them are core pairs that reach S */
    seasonPairs: number;
    corePairs: number;
  };
  /** EP from each effective level to the next (index 0 = level 1 → 2); past the end the last entry counts */
  levelCurve: number[];
  experience: {
    advancedLevelOffset: number;
    combatBase: number;
    combatMin: number;
    combatMax: number;
    killBase: number;
    killPerLevelDiff: number;
    /** extra kill EP per effective level the foe stands above the unit (none below), Produktinhaber 2026-11-21 */
    killPerLevelAbove: number;
    killMin: number;
    killMax: number;
    bossBonus: number;
    heal: number;
    healExtraTarget: number;
    rescueOrTalk: number;
  };
  growth: { smoothingLower: number; smoothingUpper: number; minOneStatPerLevel: boolean };
  levels: { max: number; promoteFrom: number };
  skills: { spPerCombat: number; spPerMissionEnd: number; loadoutBase: number; loadoutAdvanced: number };
  /** the academy (story 10.2): change the pro path from this room level for gold, learn the second path from that level for sparks */
  academy: { changePathFromLevel: number; changePathGold: number; secondPathFromLevel: number; secondPathSparks: number };
  /** lessons of the memorial hall (story 10.7): how many per act, and which lessons each hall level offers */
  memorial: { heritagePerAct: number; heritageChoiceByLevel: Array<'fixed' | 'role' | 'all'> };
  /** training ground (story 10.8): share (percent) of the deployed survivors' average EP each reserve member gets, by level */
  training: { reservePctByLevel: number[] };
  death: { scarsUntilInstantDeath: number; bleedOutTurns: number };
  /** the day change (story 5.4): new day at this local hour, at most `catchUp` day packets for days away */
  day: { resetHour: number; catchUp: number };
  /** haunts (story 5.5): how many appear, how many stay open, how many foes; the reward values are for story 5.6 */
  haunt: {
    /** haunts per day packet */
    perDay: { min: number; max: number };
    /** more than this open: the oldest one lapses */
    maxOpen: number;
    /** fewest places of a haunt; an anchor or map with fewer gets this many (Produktinhaber 2026-11-08) */
    minPlaces: number;
    /** foes = places + this, the lieutenant included (easy -1, hard +1 as on story maps) */
    extraEnemies: number;
    /** reward in percent of the story map: gold, experience */
    goldPct: number;
    expPct: number;
    /** experience in percent when the company is above the map's expected level */
    catchUpExpPct: number;
    /** from the n-th haunt cleared since the last story mission the reward is halved */
    halveFromNth: number;
    /** material of the act (`lieutenant.bounty.materialByAct`) per cleared haunt, an amount from min to max */
    material: { min: number; max: number };
    /** the enemies of a haunt wait (profile `trigger`) until the company comes this close, then attack; the lieutenant has his own radius (story maps use 3-5) */
    triggerRadius: { enemy: number; lieutenant: number };
    /** fog of war on haunts: false lifts it even on fog maps, where the foes stand far from the company (fix 2026-11-09) */
    fog: boolean;
  };
  /** timing and size of scenes and speech bubbles (story 4.5) */
  scene: {
    /** auto mode: pause after a line is shown, plus `autoPerCharMs` per character */
    autoBaseMs: number;
    autoPerCharMs: number;
    /** typewriter: characters shown per tick */
    typeCharsPerTick: number;
    typeTickMs: number;
    /** speech bubble: how long it stays in auto mode */
    bubbleAutoMs: number;
    /** speech bubble: characters per page (two lines) */
    bubbleMaxChars: number;
  };
  /** loading of on-demand files before a mission, and the retry pause of the act packs (story 7.2) */
  loading: { fetchTimeoutMs: number; packRetryBaseMs: number; packRetryMaxMs: number };
  /** campaign journal bounds (review 2026-11-07, M2): a `compact` checkpoint after this many commands, checkpoints kept */
  journal: { compactAfter: number; keepCheckpoints: number };
  /** the chronicle (story 4.7): pages of the whole season (narrative: 4 per act) */
  chronicle: {
    seasonPages: number;
    /**
     * entries the chronicle shows once their story flag is set; they are no pages and do not count towards `seasonPages` (story 9.8).
     * `readFlag` (story 11.23): once that flag is set too, the entry shows as deciphered (`chronicle.sealed.<flag>.read.title|text`)
     */
    sealed: Array<{ flag: string; act: number; readFlag?: string }>;
  };
  /** weapon chronicle (story 16.5): kills that earn a weapon its epithet; `words` = word list length per weapon type (`chronicle.word.<type>.<n>`), types without an entry keep no chronicle */
  weaponChronicle: { epithetKills: number; words: Record<string, number> };
  /** farewell card after a death (story 6.7): the button stays locked this long */
  farewell: { lockMs: number };
  /** targets of the chained act simulation (story 6.8, `pnpm sim --campaign`): NFR12 corridors, GDD gold curve */
  simulation: {
    /** the army level is the average effective level of this many strongest units */
    armySize: number;
    /** army level further than this from a node's `expectedLevel` is marked */
    levelTolerance: number;
    /** balancing lab: flag `lordDown:high` when more than this share of the won runs saw a lord go down (rescued later) */
    lordDownMax: number;
    /** balancing lab: flag `arrival:low` when fewer than this share of the scheduled campaign runs reached the node */
    arrivalMin: number;
    corridors: Record<Difficulty, { winMin?: number; winMax?: number; downsMin?: number; downsMax?: number }>;
    /** nodes where only the win rate of the corridor counts, not the downs (prologue: Rhen's fall is the defeat, story 15.10) */
    winOnly: string[];
    /** gold per story mission without side objectives [min, max]: by node id, else by act; side objectives' gold as share of the map reward */
    gold: { perNode: Record<string, [number, number]>; perAct: Record<string, [number, number]>; sideShare: [number, number] };
    /** `--start expected` (story 11.4): the gold of the company that starts act N without playing the acts before, by act */
    startExpected: Record<string, { gold: number }>;
    /** story 10.1: the rooms the home heuristic builds up first, in this order; the other rooms follow in rooms.yaml order */
    roomOrder: string[];
    /** story 10.6: the home heuristic makes fire bombs while more iron ore than this is left */
    craftIronOreAbove: number;
    /** story 11.28: the home heuristic hires tavern mercenaries up to the next mission's deploy limit, keeping `reserve` gold */
    hire: { reserve: number };
    /** simulated player profiles (`pnpm sim --profile`): how a kind of player fights and uses the home; sim-only values */
    profiles: Record<string, SimProfile>;
    /** global tuning of the simulated player's abilities (see `SimPlayerTuning`) */
    player: SimPlayerTuning;
    /** the profile the balancing lab's traffic light measures (the average player); a key of `profiles` */
    referenceProfile: string;
  };
  /** Nebel (story 2.6): `baseVision` plus the highest of `roleBonus` (class role) and `moveTypeBonus`; sight ends behind `blockers` terrain */
  /** height levels (GDD): range bonus from above, move types free of the connectors, connectors a melee blow reaches over */
  elevation: {
    rangedBonus: number;
    freeMoveTypes: MoveType[];
    meleeConnectors: TerrainConnector[];
    /** move types that may climb a ladder (fix 2026-11-08) and what the climb costs on top of the tile it reaches; missing = may not */
    climb: Partial<Record<MoveType, number>>;
  };
  /** Balliste (story 11.6): the fixed weapon (item id) and the move types that may work it from a neighbouring tile */
  ballista: { item: string; crew: MoveType[] };
  /** fog of war (story 2.6); `levelBonus` (story 11.20): extra sight per height level of the unit's tile, from level `levelBonusFrom` on */
  fog: { baseVision: number; roleBonus: Record<string, number>; moveTypeBonus: Partial<Record<MoveType, number>>; blockers: string[]; levelBonus: number; levelBonusFrom: number };
  rally: { radius: number; damage: number; hit: number };
  /** numbers of the class actions: Zielen, Fernbergen, Anfeuern (story 2.3) and the AI's detour limit around hold zones (story 2.4) */
  classActions: {
    aim: { rangeBonus: number; hit: number };
    farRescue: { range: number };
    cheer: { mov: number; hit: number };
    hold: { detourMax: number };
    /** Wirken (story 2.5): radius around the target that water puts out, rounds wind lifts fog */
    cast: { waterRadius: number; fogDuration: number };
    /** Falle legen (Fallensteller, story 10.5): reach from the trapper, class traps per trapper, fixed damage and status when one springs */
    trap: { range: number; max: number; damage: number; status: StatusId };
  };
  /** Schatten (story 10.5): without fog a hidden shadow is seen once a foe stands closer than `revealDistance` tiles */
  shadow: { revealDistance: number };
  bag: { size: number };
  economy: {
    sellRatio: number;
    upgradeCost: Array<{ level: number; gold: number; materials: Record<string, number> }>;
    upgradePerLevel: { weaponMight: number; weaponHit: number; armorDefOrRes: number };
    rerollAffix: { gold: number; arcane_dust: number; epicGold: number; epicArcaneDust: number };
    runeMerge: { count: number; goldPerTier: number };
    /** highest rune tier the enchanter merges into, by enchanter level (index = level - 1, story 10.6, `runeMergeLimit`) */
    enchanterMergeMaxTier: number[];
    recruitCost: { base: number; perLevel: number };
    /** gold per healer level (index = level - 1, story 10.1), or the herb */
    scarRemoval: { goldByLevel: number[]; altItem: string };
    potionUpgrade: Array<{ gold: number; heal: number }>;
    /** story 10.11: the smith strengthens healing potions only from this act on */
    potionUpgradeFromAct: number;
    /** effect `villageAid` (E1): extra charges of every healing potion (`use.heal`) until the end of the act */
    villageAid: { healCharges: number };
    armyLimit: number;
    /** mercenaries on top of the `armyLimit` companions (GDD: 20 + 6) */
    mercenaryLimit: number;
    /** highest upgrade the smith reaches per room level (index 0 = level 1, the camp) */
    smithMaxUpgrade: number[];
    /** smith level from which affixes can be rerolled */
    rerollFromSmithLevel: number;
    /** story 10.9: the merchant's discount in percent by its level */
    merchantDiscountByLevel: number[];
    /** story 10.9: all discounts together (priceMod and merchant) at most this many percent */
    maxDiscountPct: number;
    /** story 10.9: the deal of the day (`c.offers`) from this merchant level */
    dailyOfferFromMerchantLevel: number;
    /** story 10.9: the merchant's ember sparks: the item, from which level, how many in all, how many at once */
    emberShop: { item: string; fromMerchantLevel: number; total: number; maxOffered: number };
    /** story 10.10: gear templates of a figure from this convoy level */
    gearTemplateFromConvoyLevel: number;
    /** story 10.10: "equip the best" from this convoy level */
    equipBestFromConvoyLevel: number;
    tavern: TavernDef;
    convoySize: number;
    rarityAffixes: Record<Rarity, number>;
    rarityRuneSlots: Record<Rarity, number>;
  };
  difficulty: Record<
    Difficulty,
    {
      enemyStatPercent: number;
      /** by act (the last entry for later acts): levels on top of every enemy of a story map (not lieutenants, recruitable characters or haunts), Produktinhaber 2026-11-21 */
      enemyLevelBonus?: number[];
      aiFinishDowned: 'never' | 'fallback' | 'prefer';
      enemyAffixes: boolean;
      aiDangerAware?: boolean;
      /** D5 (2026-12-04): enemies spread their attacks, a target already struck in this phase scores lower (`ai.spreadPenalty`); off = focus fire */
      aiSpreadTargets?: boolean;
      ambushReinforcements?: boolean;
      /** the first lethal hit on a lord (`mustSurvive`) leaves 1 HP, once per battle (Produktinhaber 2026-12-04); absent = off */
      lordLastStand?: boolean;
    }
  >;
  ai: {
    killChanceWeight: number;
    counterWeight: number;
    healerBonus: number;
    lowestHpBonus: number;
    objectiveBonus: number;
    dangerPerAttacker: number;
    /** attack plans: score per height level the attacker stands on */
    highGroundBonus: number;
    supportHealBelowPercent: number;
    selfHealBelowPercent: number;
    /** score bonus for the grudge target of a lieutenant (story 3.3) */
    grudgeTargetBonus: number;
    /** D5: score malus per earlier attack on the same target in this enemy phase (only with `aiSpreadTargets`) */
    spreadPenalty: number;
    /** D5: no malus when the kill chance of the plan is at least this many percent (a sure kill stays) */
    spreadSureKillPercent: number;
    /** Wirken of enemy elementalists (story 2.5) */
    castMinTargets: number;
    castWallDetour: number;
    castLethalChance: number;
    /** profile `follow` (story 4.8): wakes when a player unit is this close and stays this close to one while it walks */
    followRadius: number;
    /** profile `follow`: path cost of a tile that a foe threatens (per foe), so it is avoided unless nothing else leads on */
    followDanger: number;
    /** `defend` and `survive`: a sleeping `trigger` unit wakes by itself after this share (percent) of the mission's rounds, rounded up */
    sleeperWakePercent: number;
    wardGuardRadius: number;
    /** simulator player for `defend`: widest line (tiles) it holds in front of the ward; wider than this it crowds the ward instead */
    wardLineMax: number;
    rescueMaxDanger: number;
  };
  /** strength, bounty and signature drop of the lieutenants (stories 3.4, 3.5) */
  lieutenant: {
    /** the grudge goes from 0 to `max` (GDD: 3); one grudge skill and one `grudge_<n>` line per step */
    grudge: { max: number };
    scaling: {
      /** how many of the company's strongest units set the level of a lieutenant (GDD: 6) */
      armySize: number;
      /** weapon tier chain: item id -> the next tier in the same group; a weapon not listed stays (the cap) */
      tierUp: Record<string, string>;
    };
    bounty: {
      /** gold per grudge level: `goldPerLevel x (grudge before the rout + 1)` */
      goldPerLevel: number;
      /** material of the act per rout, an amount from min to max */
      materials: { min: number; max: number };
      /** act number (as text) -> material id */
      materialByAct: Record<string, string>;
    };
    signature: {
      /** chance per rout (0-1) */
      chance: number;
      /** the rout (counted after this one) at which the item falls for sure, when it has not fallen yet */
      guaranteedRout: number;
    };
  };
}
