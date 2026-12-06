/** From the draft to a run request, and from the address to what the Versuch view shows. Pure. */
import type { ContentView, JobInfo, LabMeta, RunRequest } from '../../../lab/balanceApi';
import type { ArmySource, CellSpec, ExperimentInput, ExperimentResult, PlayerSpec } from '../../../lab/balanceTypes';
import { applyArmy, armyChanged, buildVariantInput, NOTE_PREFIX, variantLines } from './versuchKnobs';
import { slug } from './versuchKnobs';
import type { LabRoute } from './route';
import type { Draft, PlayerChange } from './versuchDraft';
import { runHasPlayer } from './versuchResult';
import { scopeCells, scopeCost, scopeProblem, type Scope, type ScopeCost, type ScopeProblem } from './versuchScope';

/** The measured variant of a base run is stored under this id (one per base, replaced by the next measurement). */
export const SCRATCH_PREFIX = 'versuch-';
export const scratchId = (baseId: string): string => slug(`${SCRATCH_PREFIX}${baseId.startsWith(SCRATCH_PREFIX) ? baseId.slice(SCRATCH_PREFIX.length) : baseId}`);
export const isScratch = (id: string): boolean => id.startsWith(SCRATCH_PREFIX);

/** A name a user may give a saved run (the ids the API accepts). */
export const isRunName = (s: string): boolean => /^[\w.-]+$/.test(s) && s.length <= 60;
export const runNameOf = (s: string): string => slug(s);

/** What the address says the view shows. */
export type Target =
  | { kind: 'none' }
  /** a stored variant against its base run */
  | { kind: 'variant'; baseId: string; variantId: string }
  /** two players of the same run */
  | { kind: 'players'; runId: string; to: string };

/** Route keys: `variant=<id>` (the run of the route is the base), `base=<id>` (old address: the run is the variant), `compare=<player>`. */
export function targetOf(route: LabRoute): Target {
  const { variant, base, compare } = route.extra;
  if (variant && route.run) return { kind: 'variant', baseId: route.run, variantId: variant };
  if (base && route.run) return { kind: 'variant', baseId: base, variantId: route.run };
  if (compare && route.run) return { kind: 'players', runId: route.run, to: compare };
  return { kind: 'none' };
}

export const variantExtra = (variantId: string): Record<string, string> => ({ variant: variantId });
export const compareExtra = (player: string): Record<string, string> => ({ compare: player });

/** The words of the changes a stored variant carries in its note (`Variante von <base>: a | b`). */
export function noteDescriptions(note: string | undefined): string[] {
  if (!note?.startsWith(NOTE_PREFIX)) return [];
  const rest = note.slice(note.indexOf(': ') + 2);
  return rest.split(' | ').map((s) => s.trim()).filter(Boolean);
}

export function playerSpecOf(change: PlayerChange): PlayerSpec {
  const styled = Object.keys(change.style).length > 0;
  return { label: styled ? `${change.profile}-eigen` : change.profile, profile: change.profile, ...(styled ? { style: change.style } : {}) };
}

/** A cell played by another player: the campaign army follows the player (its profile and style), other army kinds stay. */
export function withPlayer(spec: CellSpec, change: PlayerChange): CellSpec {
  const player = playerSpecOf(change);
  const army: ArmySource = spec.army.kind === 'campaign' ? { kind: 'campaign', profile: change.profile, ...(spec.army.difficulty ? { difficulty: spec.army.difficulty } : {}), ...(spec.army.start ? { start: spec.army.start } : {}), ...(spec.army.attempts ? { attempts: spec.army.attempts } : {}), ...(spec.army.haunts ? { haunts: true } : {}), ...(change.style && Object.keys(change.style).length ? { style: change.style } : {}), ...(spec.army.label ? { label: spec.army.label } : {}) } : spec.army;
  return { ...spec, player, army };
}

export interface PlanInput {
  draft: Draft;
  base: ExperimentResult;
  scope: Scope;
  balance: ContentView['balance'] | undefined;
  maps: Record<string, NonNullable<ContentView['map']>>;
  meta: Pick<LabMeta, 'patchOps' | 'limits'>;
  /** the words of the changes (the list's rows), kept in the stored variant's note */
  descriptions: readonly string[];
}

export type Plan =
  /** nothing to measure yet: no change, a bad value, a scope the server would refuse */
  | { kind: 'blocked'; errors: string[]; problem?: ScopeProblem; noChange?: boolean; cost: ScopeCost; lines: string[] }
  /** a player type the run already has: the answer needs no new measurement */
  | { kind: 'players'; to: string; cost: ScopeCost; lines: string[] }
  | { kind: 'measure'; request: RunRequest; id: string; cost: ScopeCost; lines: string[] };

/** What "Messen" would do with this draft. */
export function planMeasure(o: PlanInput): Plan {
  const { draft, base, scope } = o;
  const cells = scopeCells(base, scope);
  const cost = scopeCost(cells, base.spec.runs);
  const built = variantLines(draft.v, o.balance, o.maps);
  const armyErrors = [...new Set(cells.flatMap((c) => applyArmy(c.spec.army, draft.v.army, o.meta.patchOps).errors))];
  const errors = [...built.errors, ...armyErrors];
  const hasLines = built.lines.length > 0 || armyChanged(draft.v.army);
  const player = draft.player;
  const playerSame = !!player && player.profile === scope.player && Object.keys(player.style).length === 0;
  if (!hasLines && (!player || playerSame)) return { kind: 'blocked', errors, noChange: true, cost, lines: built.lines };
  if (errors.length) return { kind: 'blocked', errors, cost, lines: built.lines };
  if (!hasLines && player && Object.keys(player.style).length === 0 && runHasPlayer(base, player.profile) && cells.length) return { kind: 'players', to: player.profile, cost: { cells: cells.length, battles: 0 }, lines: [] };
  const problem = scopeProblem(cost, o.meta.limits);
  if (problem) return { kind: 'blocked', errors, problem, cost, lines: built.lines };
  const id = scratchId(base.spec.id);
  const specs = cells.map((c) => ({ ...(player ? withPlayer(c.spec, player) : c.spec), label: c.label }));
  const input = buildVariantInput({
    id,
    title: `Versuch zu ${base.spec.title}`,
    note: `${NOTE_PREFIX}${base.spec.id}: ${o.descriptions.join(' | ')}`,
    seed: base.spec.seed,
    runs: base.spec.runs,
    cells: specs,
    lines: built.lines,
    army: (a) => applyArmy(a, draft.v.army, o.meta.patchOps).army,
  });
  return { kind: 'measure', request: { input, force: true }, id, cost, lines: built.lines };
}

/** "Als Lauf speichern": the stored variant again under a name of its own (its cells come from the cache, so this is quick). */
export function saveRequest(variant: ExperimentResult, name: string): RunRequest {
  const input: ExperimentInput = { id: name, title: `Versuch ${name}`, ...(variant.spec.note ? { note: variant.spec.note } : {}), seed: variant.spec.seed, runs: variant.spec.runs, cells: variant.spec.cells };
  return { input, force: true };
}

/** The share of a running job in whole percent (0 when it has not reported). */
export function jobPercent(job: JobInfo | undefined): number {
  const p = job?.progress;
  return p && p.total ? Math.round((p.done / p.total) * 100) : 0;
}
