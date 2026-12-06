/**
 * Golden fixture of the simulated player (hard rule of the AI realism work, 2026-12-04): a fixed list of battles and campaign
 * snapshots whose command log and final state are pinned as hashes. The profiles standard, cautious, aggressive and collector are
 * regression anchors: whatever is added to the simulated player must leave them bit-identical. Both fixtures were written from the
 * code BEFORE any change and are never regenerated to make a check pass.
 * Two sets:
 * - live (`golden.json`): plays the real act-1 maps and campaign snapshots. A TRANSITION CHECK run by hand (`pnpm ai:golden`) by the
 *   gates of the AI work only, never by the unit suite: any change to act-1 maps, movement or balance values changes these hashes
 *   without the AI having changed. After such a content change rewrite it (`--write --force-new-fixture`) only from a commit whose
 *   AI code is proven unchanged (check that commit against the old fixture first, then write the new one).
 * - frozen (`frozen.json`): plays frozen map copies (`tests/fixtures/maps/golden_*.yaml`) from scenario files
 *   (`tests/fixtures/ai-golden/golden_*.yaml`); this is what `pnpm test` runs (`tests/unit/ai-golden.test.ts`).
 * Runner: `pnpm ai:golden` (tools/aiGolden.ts).
 * Re-pins: 2026-12-04, merge of main (PR 259) into the AI branch, whose AI code was proven identical at a1ae65ae (138 of 138 cases): road cost
 * 1/2 -> 13/16 (terrain.yaml) and the early-game rebalance changed the live hashes (all re-pinned). The frozen set keeps its a1ae65ae hashes: runCase pins
 * the road cost (1/2) and the normal act-1 enemy level bonus (+1) for scenario cases, so it does not depend on live content.
 * 2026-12-04, merge of main (mercy rules, triangle 2/20, level curve 70/80/90/100, bridges 13/16, normal aiFinishDowned never, lordLastStand, aiSpreadTargets)
 * into the AI branch: live set re-pinned (live content and the lord's last-stand awareness of the damage danger model changed the hashes). The frozen set is
 * unchanged: runCase pins triangle 1/15, the old level curve, the old normal flags, no last stand, no spreading and cost 1/2 for road and bridge family.
 * 2026-12-05, final calibration gate: live set re-pinned (123 cases) because the act-1 maps, enemyTuning and the m1_5 weapons changed; the AI code is
 * proven unchanged because the frozen set stays identical (15 of 15).
 * 2026-12-05, final gate of the hard rebuild: live set re-pinned (123 cases) because the hard act-1 maps and balance changed; the AI code is proven
 * unchanged because the frozen set is identical (15 of 15).
 * 2026-12-06, final gate of hard round 2: live set re-pinned because the hard act-1 maps changed again (m1_1 to m1_8, prologue); the AI code is
 * proven unchanged because the frozen set is identical (15 of 15).
 * 2026-12-06, prologue s_fast objectiveTuning (hard sideTurns 10): live set re-pinned (one case, live/campaign/act1/standard/s1, which plays the prologue); the AI code is
 * proven unchanged because the frozen set is identical (15 of 15).
 * The sleeper fix (autoTactics `foeTiles`, damage model only) changed no case of either set.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { autoplay, beginBattle, findNode, levelUp, nodeLevel, type Difficulty, type GameData } from '../../src/core';
import { fixtureMapsFromDisk } from '../../src/lab/node';
import { buildLab } from '../../src/lab/scenario';
import { campaignAt } from '../../tools/simMap';
import { simProfile, simulateCampaign } from '../../tools/simCampaign';

export const GOLDEN_VERSION = 1;

export interface BattleCase {
  kind: 'battle';
  id: string;
  node: string;
  difficulty: Difficulty;
  profile: string;
  /** explicit style values merged over the profile's battle part (pins old behaviour once a profile is redefined) */
  style?: Record<string, unknown>;
  seed: number;
  /** a frozen scenario file (tests/fixtures/ai-golden/*.yaml) on a frozen map copy instead of a live node of the campaign */
  scenario?: string;
}

export interface CampaignCase {
  kind: 'campaign';
  id: string;
  profile: string;
  /** explicit battle style values merged over the profile's (pins old behaviour once a profile is redefined) */
  style?: Record<string, unknown>;
  seed: number;
  maxMissions: number;
}

export type GoldenCase = BattleCase | CampaignCase;

export interface GoldenEntry {
  /** battles: how the battle ended; campaigns: missions summarised */
  outcome: string;
  turn: number;
  commands: number;
  /** sha256 of the command log (battles) or of the per-mission summary (campaigns) */
  log: string;
  /** sha256 of the reduced final state (battles) */
  state: string;
}

export interface GoldenFile {
  version: number;
  cases: Record<string, GoldenEntry>;
}

const MAPS = ['prologue', 'm1_1', 'm1_2', 'm1_3', 'm1_4', 'm1_5', 'm1_6', 'm1_7', 'm2_5', 'n6'];
/** the maps the old profiles are pinned on (6 of the 10) */
const LEGACY_MAPS = ['prologue', 'm1_2', 'm1_3', 'm1_4', 'm1_7', 'm2_5'];
const ANCHORS = ['standard', 'cautious', 'aggressive', 'collector'];

/** Every knob added by the AI realism work, explicitly off: with it a profile keeps today's behaviour after its definition changed. */
export const NEW_KNOBS_OFF: Record<string, unknown> = {
  staves: false,
  spells: false,
  aim: false,
  support: false,
  hitAndRun: false,
  items: false,
  allyHeal: false,
  focusFire: 0,
  dangerModel: 'count',
  terrain: 0,
  sideObjectives: false,
  guardWard: 0,
  // the redefined profiles pin these two: undefined = the difficulty's flags, as in the old code
  finishDowned: undefined,
  dangerAware: undefined,
};

function buildCases(): GoldenCase[] {
  const out: GoldenCase[] = [];
  const battle = (node: string, profile: string, difficulty: Difficulty, seed: number, style?: Record<string, unknown>) => {
    const id = `${node}/${profile}${style ? '+off' : ''}/${difficulty}/s${seed}`;
    out.push({ kind: 'battle', id, node, difficulty, profile, ...(style ? { style } : {}), seed });
  };
  for (const p of ANCHORS) for (const m of MAPS) for (const seed of [1, 2]) battle(m, p, 'normal', seed);
  for (const d of ['easy', 'hard'] as const) for (const m of MAPS) battle(m, 'standard', d, 1);
  // (kept although the unit suite moved to the frozen set: the fixture lists them)
  battle('m1_2', 'cautious', 'easy', 1);
  battle('m1_4', 'aggressive', 'hard', 1);
  battle('m1_5', 'standard', 'hard', 2);
  for (const p of ['average', 'novice', 'optimizer']) for (const m of LEGACY_MAPS) battle(m, p, 'normal', 1, NEW_KNOBS_OFF);
  for (const p of ['standard', 'novice']) out.push({ kind: 'campaign', id: `campaign/act1/${p}/s1`, profile: p, ...(p === 'novice' ? { style: NEW_KNOBS_OFF } : {}), seed: 1, maxMissions: 4 });
  // drop duplicates (a unit-subset case may already be in the main list)
  const seen = new Set<string>();
  return out.filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
}

export const GOLDEN_CASES: GoldenCase[] = buildCases();

/** The frozen set (what the unit suite plays): frozen map copies and scenario files; anchors, difficulty coupling, the legacy novice with its knobs off. */
export const FROZEN_CASES: BattleCase[] = (
  [
    ['golden_m1_1', 'cautious', 'easy', 1],
    ['golden_m1_1', 'standard', 'hard', 1],
    ['golden_m1_3', 'novice', 'normal', 1],
    ['golden_m1_4', 'aggressive', 'hard', 1],
    ['golden_m1_4', 'standard', 'easy', 1],
    ['golden_m1_5', 'standard', 'hard', 2],
    ['golden_m1_1', 'standard', 'normal', 2],
    ['golden_m1_7', 'collector', 'normal', 1],
    ['golden_prologue', 'standard', 'normal', 1],
    ['golden_prologue', 'average-plain', 'normal', 1],
    ['golden_prologue', 'aggressive', 'hard', 2],
    ['golden_m2_5', 'standard', 'normal', 1],
    ['golden_m2_5', 'cautious', 'hard', 1],
    ['golden_m1_2', 'standard', 'normal', 1],
    ['golden_m1_2', 'cautious', 'hard', 2],
  ] as const
).map(([node, profile, difficulty, seed]) => {
  const style = profile === 'novice' ? NEW_KNOBS_OFF : undefined;
  return { kind: 'battle', id: `${node}/${profile}${style ? '+off' : ''}/${difficulty}/s${seed}`, node, difficulty, profile, ...(style ? { style } : {}), seed, scenario: `tests/fixtures/ai-golden/${node}.yaml` };
});

export type GoldenSet = 'live' | 'frozen';
export const FIXTURE_FILES: Record<GoldenSet, string> = { live: 'tests/fixtures/ai-golden/golden.json', frozen: 'tests/fixtures/ai-golden/frozen.json' };
export const CASES_OF: Record<GoldenSet, GoldenCase[]> = { live: GOLDEN_CASES, frozen: FROZEN_CASES };

const sha = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex');

/** Plays one case and reduces it to hashes. `trace` proves that explaining a battle does not change it. */
export function runCase(data: GameData, c: GoldenCase, trace?: Parameters<typeof autoplay>[4]): GoldenEntry {
  if (c.kind === 'campaign') {
    const sim = simulateCampaign(data, { runs: 1, seed: c.seed, difficulty: 'normal', deathMode: 'standard', profile: c.profile, ...(c.style ? { battleStyle: c.style } : {}), maxMissions: c.maxMissions });
    const summary = {
      finished: sim.finished,
      endGold: sim.endGold,
      endArmyLevel: sim.endArmyLevel,
      spent: sim.spent,
      hired: sim.hired,
      haunts: sim.haunts,
      missions: sim.missions.map((m) => ({
        node: m.node,
        reached: m.reached,
        wins: m.wins,
        cleared: m.cleared,
        downs: m.downs,
        gold: m.gold,
        sideGold: m.sideGold,
        armyLevel: m.armyLevel,
        deaths: m.deaths,
        turns: m.turns,
        actions: m.actions,
        deployed: m.deployed,
        side: m.side,
      })),
    };
    return { outcome: `${sim.missions.length} missions`, turn: 0, commands: summary.missions.reduce((a, m) => a + m.actions, 0), log: sha(summary), state: sha(summary.missions.map((m) => m.armyLevel)) };
  }
  let start;
  // the frozen set keeps the early-game balance it was pinned on: normal act 1 had +1 enemy level before PR 259 (2026-12-04) made it +0
  // likewise a road step costs 1/2 (13/16 since PR 259), so the frozen hashes do not depend on live terrain.yaml
  // main's mercy rules (2026-12-04, merged into the AI branch): the frozen set keeps the pre-merge game rules, so it pins the triangle 1/15,
  // the old level curve (100 XP for the first four levels), normal aiFinishDowned fallback, no last stand and no spread (flags off)
  if (c.scenario) {
    const half = (tid: string) => {
      const terr = data.terrain[tid]!;
      return [tid, { ...terr, cost: Object.fromEntries(Object.keys(terr.cost).map((k) => [k, 0.5])) as typeof terr.cost }] as const;
    };
    const diff = data.balance.difficulty;
    const old = (d: Difficulty) => ({ ...diff[d]!, lordLastStand: false, aiSpreadTargets: false });
    data = {
      ...data,
      balance: {
        ...data.balance,
        triangle: { ...data.balance.triangle, hit: 15, damage: 1 },
        levelCurve: [100, 100, 100, 100, ...data.balance.levelCurve.slice(4)],
        difficulty: {
          ...diff,
          easy: old('easy'),
          normal: { ...old('normal'), enemyLevelBonus: [1, 3], aiFinishDowned: 'fallback' },
          hard: old('hard'),
        },
      },
      terrain: { ...data.terrain, ...Object.fromEntries(['road', 'bridge', 'boardwalk', 'footbridge', 'rope_bridge'].map(half)) },
    };
  }
  if (c.scenario) {
    const raw = { ...(parse(readFileSync(c.scenario, 'utf8')) as object), seed: c.seed, difficulty: c.difficulty };
    start = buildLab(data, raw, fixtureMapsFromDisk(), c.scenario).state;
  } else {
    const node = findNode(data, c.node)!;
    const camp = campaignAt(data, c.seed, c.node, c.difficulty, 'standard');
    const level = nodeLevel(data, camp, node);
    for (const u of camp.roster) while (u.level < level) levelUp(data, u, camp.rng);
    start = beginBattle(data, camp, c.node, camp.roster.map((u) => u.id)).state;
  }
  const style = { ...simProfile(data, c.profile)!.battle, ...c.style };
  const { state, log } = autoplay(data, start, 2000, style, trace);
  const reduced = {
    outcome: state.outcome ?? 'none',
    turn: state.turn,
    units: state.units.map((u) => [u.uid, u.hp, u.pos, u.downed, u.gone ?? null] as const).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)),
    stats: state.stats,
  };
  return { outcome: state.outcome ?? 'none', turn: state.turn, commands: log.length, log: sha(log), state: sha(reduced) };
}
