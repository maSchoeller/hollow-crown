/** The sheet "Lauf starten": preset order, the own scope, its size and the request it becomes. Pure. */
import type { Difficulty } from '../../../core';
import type { LabMeta, PresetInfo, RunRequest } from '../../../lab/balanceApi';
import type { ArmySource, ExperimentInput } from '../../../lab/balanceTypes';
import { PRESET_ORDER, PRESET_WORDS, SHEET } from '../strings/laeufe';

/** The run counts the sheet offers; 20 is the usual one. */
export const RUN_CHOICES = [20, 40, 100] as const;
export const DEFAULT_RUNS = 20;
export const DEFAULT_SEED = 1;

export type ArmyChoice = 'campaign' | 'fresh' | 'chain';
export const ARMY_CHOICES: readonly ArmyChoice[] = ['campaign', 'fresh', 'chain'];

export interface CustomScope {
  nodes: string[];
  difficulties: Difficulty[];
  players: string[];
  armies: ArmyChoice[];
  runs: number;
  seed: number;
}

/** The four presets of the owner first, the others after them in the server's order. */
export function orderedPresets(presets: PresetInfo[]): PresetInfo[] {
  const first = PRESET_ORDER.flatMap((id) => presets.filter((p) => p.id === id));
  return [...first, ...presets.filter((p) => !(PRESET_ORDER as readonly string[]).includes(p.id))];
}

export const presetTitle = (p: PresetInfo): string => PRESET_WORDS[p.id]?.title ?? p.title;
export const presetText = (p: PresetInfo): string => PRESET_WORDS[p.id]?.text ?? p.note ?? '';

/** The preset the sheet opens on: the asked one when it exists, else the overview, else the first. */
export const initialPreset = (presets: PresetInfo[], asked?: string): string => presets.find((p) => p.id === asked)?.id ?? presets.find((p) => p.id === 'overview')?.id ?? orderedPresets(presets)[0]?.id ?? '';

/** The mission a preset with a mission variable starts on: the first story mission after the prologue. */
export function defaultMission(meta: Pick<LabMeta, 'nodes'>): string {
  const story = meta.nodes.filter((n) => n.kind === 'story');
  return (story[1] ?? story[0] ?? meta.nodes[0])?.id ?? '';
}

/** All story missions, all difficulties, the reference player, the campaign army. */
export function defaultScope(meta: Pick<LabMeta, 'nodes' | 'difficulties' | 'referenceProfile'>): CustomScope {
  return {
    nodes: meta.nodes.filter((n) => n.kind === 'story').map((n) => n.id),
    difficulties: meta.difficulties.map((d) => d.id),
    players: [meta.referenceProfile],
    armies: ['campaign'],
    runs: DEFAULT_RUNS,
    seed: DEFAULT_SEED,
  };
}

export const cellCount = (s: CustomScope): number => s.nodes.length * s.difficulties.length * s.players.length * s.armies.length;
export const battleCount = (cells: number, runs: number): number => cells * runs;

export type ScopeProblem = 'nodes' | 'difficulties' | 'players' | 'armies' | 'tooBig' | 'runs';

/** What keeps an own scope from starting; the sentence for it is in `scopeProblemText`. */
export function scopeProblem(s: CustomScope, meta: Pick<LabMeta, 'limits'>): ScopeProblem | undefined {
  if (!s.nodes.length) return 'nodes';
  if (!s.difficulties.length) return 'difficulties';
  if (!s.players.length) return 'players';
  if (!s.armies.length) return 'armies';
  if (!Number.isInteger(s.runs) || s.runs < 1 || s.runs > meta.limits.maxRuns) return 'runs';
  if (cellCount(s) > meta.limits.maxCells || battleCount(cellCount(s), s.runs) > meta.limits.maxBattles) return 'tooBig';
  return undefined;
}

export function scopeProblemText(p: ScopeProblem, meta: Pick<LabMeta, 'limits'>): string {
  switch (p) {
    case 'nodes':
      return SHEET.needNodes;
    case 'difficulties':
      return SHEET.needDifficulties;
    case 'players':
      return SHEET.needPlayers;
    case 'armies':
      return SHEET.needArmies;
    case 'runs':
      return SHEET.runsOutOfRange(meta.limits.maxRuns);
    case 'tooBig':
      return SHEET.tooBig(meta.limits.maxBattles);
  }
}

const armyOf = (c: ArmyChoice): ArmySource => (c === 'campaign' ? { kind: 'campaign', profile: '$player' } : { kind: c });

/** `lauf-20261205-1033`: a fresh name, so an own run never collides with a stored one of another scope. */
export function runStamp(now: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `lauf-${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}`;
}

export function customRequest(s: CustomScope, now: Date): RunRequest {
  const input: ExperimentInput = {
    id: runStamp(now),
    title: SHEET.customTitle(s.nodes.length, s.difficulties.length),
    seed: s.seed,
    runs: s.runs,
    matrix: { nodes: s.nodes, difficulties: s.difficulties, players: s.players, armies: s.armies.map(armyOf) },
  };
  return { input, runs: s.runs, seed: s.seed, name: input.id };
}

/** A preset run: its own runs and seed, the mission when it needs one. */
export function presetRequest(p: PresetInfo, node: string): RunRequest {
  return { preset: p.id, ...(p.needsNode ? { node } : {}) };
}

/** Size of a preset run in cells and battles. */
export const presetSize = (p: PresetInfo): { cells: number; runs: number; battles: number } => ({ cells: p.cells, runs: p.runs, battles: battleCount(p.cells, p.runs) });

/** Toggles a value in a list, keeping the order of `all` when given. */
export function toggled<T>(list: T[], value: T, all?: readonly T[]): T[] {
  const next = list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
  return all ? all.filter((x) => next.includes(x)) : next;
}
