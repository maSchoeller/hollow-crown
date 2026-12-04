/**
 * Golden fixture of the simulated player (hard rule of the AI realism work, 2026-12-04): a fixed list of battles and campaign
 * snapshots whose command log and final state are pinned as hashes in `tests/fixtures/ai-golden/golden.json`. The profiles
 * standard, cautious, aggressive and collector are regression anchors: whatever is added to the simulated player must leave
 * them bit-identical. The fixture was written from the code BEFORE any change and is never regenerated to make a check pass.
 * Runner: `pnpm ai:golden` (tools/aiGolden.ts); the unit subset runs in tests/unit/ai-golden.test.ts.
 */
import { createHash } from 'node:crypto';
import { autoplay, beginBattle, findNode, levelUp, nodeLevel, type Difficulty, type GameData } from '../../src/core';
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
  /** member of the small subset the unit test plays */
  unit?: boolean;
}

export interface CampaignCase {
  kind: 'campaign';
  id: string;
  profile: string;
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
};

const UNIT_IDS = new Set([
  'prologue/standard/normal/s1',
  'm1_2/cautious/easy/s1',
  'm1_4/aggressive/hard/s1',
  'm1_7/collector/normal/s1',
  'm1_3/novice+off/normal/s1',
  'm1_5/standard/hard/s2',
]);

function buildCases(): GoldenCase[] {
  const out: GoldenCase[] = [];
  const battle = (node: string, profile: string, difficulty: Difficulty, seed: number, style?: Record<string, unknown>) => {
    const id = `${node}/${profile}${style ? '+off' : ''}/${difficulty}/s${seed}`;
    out.push({ kind: 'battle', id, node, difficulty, profile, ...(style ? { style } : {}), seed, ...(UNIT_IDS.has(id) ? { unit: true } : {}) });
  };
  for (const p of ANCHORS) for (const m of MAPS) for (const seed of [1, 2]) battle(m, p, 'normal', seed);
  for (const d of ['easy', 'hard'] as const) for (const m of MAPS) battle(m, 'standard', d, 1);
  // the unit subset also draws on these two combinations
  battle('m1_2', 'cautious', 'easy', 1);
  battle('m1_4', 'aggressive', 'hard', 1);
  battle('m1_5', 'standard', 'hard', 2);
  for (const p of ['average', 'novice', 'optimizer']) for (const m of LEGACY_MAPS) battle(m, p, 'normal', 1, NEW_KNOBS_OFF);
  for (const p of ['standard', 'novice']) out.push({ kind: 'campaign', id: `campaign/act1/${p}/s1`, profile: p, seed: 1, maxMissions: 4 });
  // drop duplicates (a unit-subset case may already be in the main list)
  const seen = new Set<string>();
  return out.filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
}

export const GOLDEN_CASES: GoldenCase[] = buildCases();
export const UNIT_CASES: BattleCase[] = GOLDEN_CASES.filter((c): c is BattleCase => c.kind === 'battle' && !!c.unit);

const sha = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex');

/** Plays one case and reduces it to hashes. `trace` proves that explaining a battle does not change it. */
export function runCase(data: GameData, c: GoldenCase, trace?: Parameters<typeof autoplay>[4]): GoldenEntry {
  if (c.kind === 'campaign') {
    const sim = simulateCampaign(data, { runs: 1, seed: c.seed, difficulty: 'normal', deathMode: 'standard', profile: c.profile, maxMissions: c.maxMissions });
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
  const node = findNode(data, c.node)!;
  const camp = campaignAt(data, c.seed, c.node, c.difficulty, 'standard');
  const level = nodeLevel(data, camp, node);
  for (const u of camp.roster) while (u.level < level) levelUp(data, u, camp.rng);
  const start = beginBattle(data, camp, c.node, camp.roster.map((u) => u.id)).state;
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
