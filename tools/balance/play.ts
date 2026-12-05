/**
 * Balancing lab: one simulated battle of a cell. Builds the army the cell's source asks for (`chain`, `fresh`, `synthetic`, or a
 * `campaign` snapshot), plays the battle with autoplay and returns the run row. A pure function of (content, cell, seed, snapshot),
 * so a run can be repeated with a trace and gives the same battle.
 */
import {
  findNode,
  nodeAct,
  nodeLevel,
  type AutoTrace,
  type CampaignState,
  type CampaignNodeDef,
  type DeathMode,
  type GameData,
  type SimBattleStyle,
} from '../../src/core';
import { unitFigures } from '../../src/lab/balancePower';
import type { CellSpec, PlayerSpec, RunRow, UnitSummary } from '../../src/lab/balanceTypes';
import { campaignAt, campaignChained, playMapBattle, prepareRoster, type MapBattle } from '../simMap';
import { armyLevel, simProfile } from '../simCampaign';
import { ArmyError, buildSynthetic, unitSummaries } from './army';

/** The node a cell names: a campaign node id or a map id. */
export function resolveNode(data: GameData, token: string): CampaignNodeDef {
  const node = findNode(data, token) ?? Object.values(data.acts).flatMap((a) => a.nodes).find((n) => n.map === token);
  if (!node) throw new Error(`no campaign node or map "${token}"`);
  return node;
}

/** The battle style of a player: the profile's battle part with the single fields of `style` on top (undefined = standard play). */
export function playerStyle(data: GameData, p: PlayerSpec): Partial<SimBattleStyle> | undefined {
  const base = simProfile(data, p.profile)?.battle;
  return p.style ? { ...base, ...p.style } : base;
}

export const deathOf = (c: CellSpec): DeathMode => c.death ?? 'standard';

/** What `playCellRun` returns: the row, the roster of the run (for the army summary) and, for a trace re-run, the full battle. */
export interface CellRun {
  row: RunRow;
  units: UnitSummary[];
  expectedLevel: number;
  battle?: MapBattle;
}

export function notArrived(run: number, seed: number): RunRow {
  return { seed, run, outcome: 'notArrived', turns: 0, downs: 0, fallen: [], lost: [], lordDown: false, side: {}, armyLevel: 0, armyPower: 0, deployed: 0, ms: 0 };
}

/**
 * Plays run `run` (seed `seed`) of `cell`. `snapshot` is the campaign before the node for army source `campaign` (null/undefined =
 * the simulated campaign never got there: not arrived). `trace` is given to autoplay (only when one run is re-run to be recorded).
 */
export function playCellRun(data: GameData, cell: CellSpec, run: number, seed: number, snapshot?: CampaignState | null, trace?: AutoTrace): CellRun {
  const node = resolveNode(data, cell.node);
  const style = playerStyle(data, cell.player);
  const death = deathOf(cell);
  const a = cell.army;
  let c: CampaignState | null;
  let deploy: string[] | undefined;
  switch (a.kind) {
    case 'chain':
      c = campaignChained(data, seed, node.id, cell.difficulty, a.chainDifficulty ?? cell.difficulty, death, style);
      break;
    case 'fresh':
      c = campaignAt(data, seed, node.id, cell.difficulty, death);
      break;
    case 'synthetic':
      c = campaignAt(data, seed, node.id, cell.difficulty, death);
      // the roster must be what the flags/leave of the cell leave, before patches look at units
      prepareRoster(data, c, { flags: cell.flags ?? [], leave: cell.leave ?? [] });
      deploy = buildSynthetic(data, c, node.id, a).deploy;
      break;
    case 'campaign':
      c = snapshot ? structuredClone(snapshot) : null;
      if (c) {
        c.settings.difficulty = cell.difficulty;
        c.settings.deathMode = death;
      }
      break;
  }
  if (!c) return { row: notArrived(run, seed), units: [], expectedLevel: 0 };
  const company = c;
  // synthetic armies had flags and leave applied above; the other sources apply them now, `promote` always (as `pnpm sim --promote`)
  prepareRoster(data, c, { flags: a.kind === 'synthetic' ? [] : (cell.flags ?? []), leave: a.kind === 'synthetic' ? [] : (cell.leave ?? []), ...(cell.promote ? { promote: cell.promote } : {}) });
  const order = (deploy ?? company.roster.map((u) => u.id)).filter((id) => company.roster.some((u) => u.id === id));
  const expectedLevel = nodeLevel(data, c, node);
  const level = armyLevel(data, c);
  const battle = playMapBattle(data, c, node.id, style, order, run, seed, trace);
  const m = battle.row;
  const map = data.maps[battle.state.mapId]!;
  const lords = map.objectives.defeat.flatMap((d) => ('unit' in d ? [d.unit] : []));
  const player = battle.start.units.filter((u) => u.team === 'player');
  const row: RunRow = {
    seed,
    run,
    outcome: m.outcome ?? 'timeout',
    ...(m.defeatReason ? { defeatReason: m.defeatReason } : {}),
    stopped: battle.stopped,
    turns: m.turns ?? 0,
    downs: m.downs ?? 0,
    deaths: new Set(battle.events.flatMap((e) => (e.t === 'died' && player.some((u) => u.uid === e.unit) ? [e.unit] : []))).size,
    fallen: m.fallen ?? [],
    lost: m.lost ?? [],
    // every team: an escort NPC or ally of a defeat objective counts, and a lord who went down but was rescued does too
    lordDown: lords.some((id) => battle.events.some((e) => (e.t === 'downed' || e.t === 'died') && e.unit === id)),
    lastStand: battle.events.some((e) => e.t === 'lastStand'),
    side: m.side ?? {},
    ...(m.sidePlan ? { sidePlan: m.sidePlan } : {}),
    armyLevel: level,
    armyPower: player.reduce((n, u) => n + unitFigures(data, u).power, 0),
    deployed: player.length,
    ms: m.ms ?? 0,
  };
  return { row, units: unitSummaries(data, c.roster, new Set(player.map((u) => u.id))), expectedLevel, battle };
}

/** The act of a node (campaign snapshots are taken per act). */
export const actOfNode = (data: GameData, nodeId: string): number => nodeAct(data, nodeId) ?? 1;

export { ArmyError };
