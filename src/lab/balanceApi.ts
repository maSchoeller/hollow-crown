/**
 * Balancing lab: the wire format between the dev UI (src/devtools/lab) and the serve-only Vite plugin (tools/balance/vitePlugin.ts),
 * `/__lab/api/*`. Pure types and constants, browser-safe. The experiment/record formats themselves are in balanceTypes.ts.
 *
 *   GET  meta                      LabMeta (nodes, profiles, knobs, presets, corridors, hashes)
 *   GET  experiments               ExperimentIndexEntry[] with the hashes (ExperimentListEntry[])
 *   GET  experiments/<id>          ExperimentResult
 *   POST run                       RunRequest -> JobInfo (queued, one run at a time)
 *   GET  jobs                      JobInfo[] (newest first)
 *   GET  jobs/<id>                 JobInfo
 *   GET  jobs/<id>/events          text/event-stream of JobInfo snapshots until the job ends
 *   POST jobs/<id>/cancel          JobInfo
 *   POST record                    { experiment, cell, seed } -> BattleRecord
 *   GET  why?experiment=&cell=     { lines: string[] }
 *   GET  enemy?node=               { node, difficulties: Record<Difficulty, CellEnemy> }
 * Errors: HTTP status >= 400 with `{ error: string }`.
 */
import type { Difficulty, SimBattleStyle, SimHomeStyle } from '../core';
import type { WhyAggregate } from './whyAggregate';
import type { CellEnemy, ExperimentIndexEntry, ExperimentInput, ProgressLine } from './balanceTypes';

/** Ids that may appear in a path, a file name or a command line (experiment ids, job ids, node ids, profile ids). */
export const ID_PATTERN = /^[\w.-]+$/;
export const API_BASE = '/__lab/api';

export interface MetaNode {
  id: string;
  /** German title (locale `node.<id>.title`; the id when missing) */
  name: string;
  map: string;
  act: number;
  expectedLevel: number;
  kind: 'story' | 'side';
}

/** One slider of a custom player: a field of `SimBattleStyle`. */
export interface StyleKnob {
  key: keyof SimBattleStyle;
  label: string;
  hint: string;
  type: 'number' | 'boolean' | 'choice';
  min: number;
  max: number;
  step: number;
  /** `choice` only: the values the field may take (a string or, for a switch with a third state, a boolean) */
  options?: Array<{ value: string | boolean; label: string }>;
  /** `choice` only: the label of the unset state (the field is left out and the value comes from the difficulty); without it a choice is always set */
  inherit?: string;
  /** the standard AI's value; null = unset (inherits from the difficulty) */
  default: number | boolean | string | null;
}

/** A value of a custom player's style field. */
export type StyleValue = number | boolean | string;

export interface MetaProfile {
  id: string;
  /** German name */
  label: string;
  battle: SimBattleStyle;
  home: SimHomeStyle;
  /** the yardstick profile (the traffic light measures this player) */
  reference: boolean;
}

export interface PresetInfo {
  id: string;
  title: string;
  note?: string;
  cells: number;
  runs: number;
  /** the preset has a `$node` variable: the request must give `node` */
  needsNode: boolean;
}

export interface ArmyKindInfo {
  kind: 'chain' | 'fresh' | 'synthetic' | 'campaign';
  label: string;
  description: string;
}

export interface PatchOpInfo {
  op: string;
  description: string;
}

export interface Corridor {
  winMin?: number;
  winMax?: number;
  downsMin?: number;
  downsMax?: number;
}

export interface LabMeta {
  nodes: MetaNode[];
  difficulties: Array<{ id: Difficulty; label: string }>;
  profiles: MetaProfile[];
  referenceProfile: string;
  styleKnobs: StyleKnob[];
  presets: PresetInfo[];
  armyKinds: ArmyKindInfo[];
  patchOps: PatchOpInfo[];
  corridors: Record<Difficulty, Corridor>;
  winOnly: string[];
  levelTolerance: number;
  lordDownMax: number;
  arrivalMin: number;
  /** content and engine hashes now: an experiment with other hashes is stale */
  hashes: { content: string; engine: string };
  limits: { maxRuns: number; maxCells: number; maxBattles: number };
}

/** An index entry plus the hashes of the experiment file, so the picker can show "stale" without loading it. */
export interface ExperimentListEntry extends ExperimentIndexEntry {
  contentHash?: string;
  engineHash?: string;
}

/** POST run: a preset or a full experiment input, with the options the CLI knows. */
export interface RunRequest {
  /** preset id (tools/balance/presets) OR `input` */
  preset?: string;
  /** fills `$node` of a preset */
  node?: string;
  input?: ExperimentInput;
  runs?: number;
  seed?: number;
  /** id of the stored experiment (default: the preset's / input's id) */
  name?: string;
  /** content overrides for the whole experiment, `file#path=value` */
  overrides?: string[];
  /** replace a stored experiment of the same id that has another spec */
  force?: boolean;
  /** ignore the cell cache */
  noCache?: boolean;
}

export type JobKind = 'run' | 'record' | 'why' | 'enemy' | 'meta';
export type JobState = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';

export interface JobInfo {
  id: string;
  kind: JobKind;
  /** one line for the UI ("Übersicht" preset, "Protokoll …") */
  title: string;
  state: JobState;
  /** place in the queue (1 = next) while queued */
  position?: number;
  createdAt: string;
  startedAt?: string;
  finishedAt?: string;
  /** the latest progress line of a run */
  progress?: Extract<ProgressLine, { type: 'progress' }>;
  /** id of the experiment a finished run wrote */
  experimentId?: string;
  error?: string;
}

export const isFinished = (s: JobState): boolean => s === 'done' || s === 'failed' || s === 'cancelled';

export interface WhyResponse {
  lines: string[];
  /** absent when the cell has no lost run */
  aggregate?: WhyAggregate;
  /** lost runs of the cell / runs that reached the mission */
  lost?: number;
  arrived?: number;
}

export interface EnemyResponse {
  node: string;
  difficulties: Partial<Record<Difficulty, CellEnemy>>;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// GET content[?node=<id>]: the current values the "Stellschrauben" view shows next to its inputs (raw content, before any override)
// ---------------------------------------------------------------------------------------------------------------------------------

/** One unit of a map or of a reinforcement wave, as the content file has it. `raw` is the whole entry (for replacing it by an override). */
export interface ContentUnit {
  /** the unit's `id` (map units); reinforcement units have none: they are addressed by their index */
  id?: string;
  /** override path of this entry: `units[id=h9]`, `reinforcements[0].units[1]` */
  path: string;
  classId: string;
  level: number;
  /** the `difficulty` tag; absent = on every difficulty */
  difficulty?: string[];
  boss?: boolean;
  raw: Record<string, unknown>;
}

export interface ContentWave {
  index: number;
  turn?: number;
  units: ContentUnit[];
}

export interface ContentView {
  balance: {
    difficulty: Record<string, Record<string, unknown>>;
    experience: Record<string, unknown>;
    levelCurve: number[];
    levels: Record<string, unknown>;
    armySize: number;
  };
  map?: {
    node: string;
    /** the file token overrides use, `acts/act1/maps/m1_1_steckbriefe` */
    file: string;
    /** the deploy slots (`deploy.slots`); absent when the map has none */
    deploySlots?: Array<[number, number]>;
    units: ContentUnit[];
    reinforcements: ContentWave[];
  };
}
