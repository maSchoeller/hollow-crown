/**
 * Balancing lab: reading an experiment spec. `parseExperiment` checks a parsed YAML/JSON document, `resolveExperiment` expands the
 * compact matrix into cells and merges the global overrides. Pure (no fs, no hashing), see balanceTypes.ts for the formats.
 */
import { z } from 'zod';
import { parseOverride, toOverride } from './balanceOverrides';
import type { ArmySource, CellAxes, CellSpec, ExperimentInput, ExperimentSpec, MatrixSpec, Override, PlayerSpec } from './balanceTypes';

const difficulty = z.enum(['easy', 'normal', 'hard']);
const death = z.enum(['classic', 'standard', 'casual']);
const rank = z.enum(['C', 'B', 'A', 'S']);
const slot = z.enum(['mainHand', 'offHand', 'head', 'body', 'accessory1', 'accessory2']);
const units = z.union([
  z.literal('all'),
  z.array(z.string()),
  z.object({ top: z.number().int().min(1) }).strict(),
  z.object({ bottom: z.number().int().min(1) }).strict(),
  z.object({ class: z.string() }).strict(),
]);

const patch = z.discriminatedUnion('op', [
  z.object({ op: z.literal('level'), units: units.optional(), level: z.number().int().min(1) }).strict(),
  z.object({ op: z.literal('promote'), units: units.optional(), path: z.string() }).strict(),
  z.object({ op: z.literal('secondPath'), units: units.optional(), classId: z.string() }).strict(),
  z
    .object({ op: z.literal('equip'), units: units.optional(), item: z.string(), slot: slot.optional(), upgrade: z.number().int().min(0).optional(), affixes: z.array(z.string()).optional(), runes: z.array(z.string().nullable()).optional() })
    .strict(),
  z.object({ op: z.literal('upgrade'), units: units.optional(), slot, level: z.number().int().min(0) }).strict(),
  z.object({ op: z.literal('rune'), units: units.optional(), slot, runes: z.array(z.string().nullable()) }).strict(),
  z.object({ op: z.literal('affix'), units: units.optional(), slot, affixes: z.array(z.string()) }).strict(),
  z.object({ op: z.literal('skill'), units: units.optional(), skill: z.string(), as: z.enum(['mastered', 'loadout', 'both']).optional() }).strict(),
  z.object({ op: z.literal('trait'), units: units.optional(), traits: z.array(z.string()) }).strict(),
  z.object({ op: z.literal('heritage'), units: units.optional(), skill: z.string() }).strict(),
  z.object({ op: z.literal('support'), pair: z.string(), rank }).strict(),
  z.object({ op: z.literal('room'), room: z.string(), level: z.number().int().min(1) }).strict(),
  z.object({ op: z.literal('sparks'), count: z.number().int().min(0) }).strict(),
  z.object({ op: z.literal('consumable'), units: units.optional(), item: z.string(), count: z.number().int().min(1).optional() }).strict(),
  z.object({ op: z.literal('gold'), amount: z.number() }).strict(),
  z.object({ op: z.literal('material'), id: z.string(), count: z.number().int().min(0) }).strict(),
  z.object({ op: z.literal('scar'), units: units.optional(), scar: z.string() }).strict(),
  z.object({ op: z.literal('grudge'), lieutenant: z.string(), grudge: z.number().int().min(0).max(3) }).strict(),
  z.object({ op: z.literal('deploy'), strategy: z.enum(['roster', 'strongest', 'weakest']).optional(), units: z.array(z.string()).optional(), max: z.number().int().min(1).optional() }).strict(),
]);

const style = z
  .object({
    healBelow: z.number(),
    lowHp: z.number(),
    dangerWeight: z.number(),
    dangerShift: z.number(),
    errandDanger: z.number(),
    chests: z.boolean(),
    mistakes: z.number(),
    finishDowned: z.enum(['never', 'fallback', 'prefer']),
    dangerAware: z.boolean(),
    staves: z.boolean(),
    staffHealBelow: z.number(),
    spells: z.boolean(),
    aim: z.boolean(),
    support: z.boolean(),
    hitAndRun: z.boolean(),
    items: z.boolean(),
    allyHeal: z.boolean(),
    focusFire: z.number(),
    dangerModel: z.enum(['count', 'damage']),
    terrain: z.number(),
    sideObjectives: z.boolean(),
    guardWard: z.number(),
  })
  .partial()
  .strict();
const army = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('chain'), chainDifficulty: difficulty.optional(), label: z.string().optional() }).strict(),
  z.object({ kind: z.literal('fresh'), label: z.string().optional() }).strict(),
  z
    .object({
      kind: z.literal('synthetic'),
      level: z.union([z.number().int().min(1), z.object({ expectedOffset: z.number().int() }).strict()]),
      gear: z.object({ weaponUpgrade: z.number().int().min(0).optional(), armorUpgrade: z.number().int().min(0).optional() }).strict().optional(),
      promote: z.enum(['a', 'b']).optional(),
      patch: z.array(patch).optional(),
      label: z.string().optional(),
    })
    .strict(),
  z.object({ kind: z.literal('campaign'), profile: z.string(), difficulty: difficulty.optional(), start: z.enum(['chained', 'expected']).optional(), style: style.optional(), attempts: z.number().int().min(1).max(200).optional(), haunts: z.boolean().optional(), label: z.string().optional() }).strict(),
]);

const player = z.object({ label: z.string(), profile: z.string().optional(), style: style.optional() }).strict();
const override = z.union([z.string(), z.object({ file: z.string(), path: z.string(), op: z.enum(['set', 'add', 'sub', 'mul', 'append', 'remove']), value: z.unknown().optional() }).strict()]);
const flags = z.array(z.string());

const cell = z
  .object({
    node: z.string(),
    difficulty,
    death: death.optional(),
    player,
    army,
    overrides: z.array(override).optional(),
    overrideLabel: z.string().optional(),
    flags: flags.optional(),
    leave: z.array(z.string()).optional(),
    promote: z.enum(['a', 'b']).optional(),
    label: z.string().optional(),
  })
  .strict();

const matrix = z
  .object({
    nodes: z.array(z.string()).min(1),
    difficulties: z.array(difficulty).min(1),
    players: z.array(z.union([z.string(), player])).min(1),
    armies: z.array(army).min(1),
    overrideSets: z.array(z.object({ label: z.string(), overrides: z.array(override) }).strict()).optional(),
    death: death.optional(),
    flags: flags.optional(),
    leave: z.array(z.string()).optional(),
    promote: z.enum(['a', 'b']).optional(),
  })
  .strict();

const experiment = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9_.-]+$/, 'id: letters, digits, _ . - only (it is the file name)'),
    title: z.string(),
    note: z.string().optional(),
    seed: z.number().int().default(1),
    runs: z.number().int().min(1).default(20),
    overrides: z.array(override).optional(),
    matrix: matrix.optional(),
    cells: z.array(cell).optional(),
  })
  .strict();

export class SpecError extends Error {}

/** Checks a parsed spec document; throws a `SpecError` listing every problem with its path. */
export function parseExperiment(doc: unknown): ExperimentInput {
  const r = experiment.safeParse(doc);
  if (!r.success) throw new SpecError(`experiment spec: ${r.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ')}`);
  if (!r.data.matrix && !r.data.cells?.length) throw new SpecError('experiment spec: needs a matrix or cells');
  return r.data as ExperimentInput;
}

/** Tries per mission of the campaign before a node when a spec does not say (first try plus three restarts, as `tools/simCampaign.ts` plays them). */
export const CAMPAIGN_ATTEMPTS = 4;

/** `attempts` of a campaign army as the engine plays it. */
export const attemptsOf = (a: ArmySource): number => (a.kind === 'campaign' ? (a.attempts ?? CAMPAIGN_ATTEMPTS) : CAMPAIGN_ATTEMPTS);

/** The army without default `attempts` and `haunts: false` (so cell keys and labels of existing experiments stay as they were). */
export function normalizeArmy(a: ArmySource): ArmySource {
  if (a.kind !== 'campaign') return a;
  const rest: Record<string, unknown> = { ...a };
  if (a.attempts === CAMPAIGN_ATTEMPTS) delete rest.attempts;
  if (a.haunts === false) delete rest.haunts;
  return rest as ArmySource;
}

/** `haunts: true` of a campaign army: the simulated player plays the optional fights of the home map as its profile says (`home.haunts`). */
export const hauntsOf = (a: ArmySource): boolean => a.kind === 'campaign' && a.haunts === true;

/** `--haunts`: every campaign army of the spec (matrix and cells) plays haunts. */
export function withHaunts(input: ExperimentInput): ExperimentInput {
  const set = (a: ArmySource): ArmySource => (a.kind === 'campaign' ? normalizeArmy({ ...a, haunts: true }) : a);
  return {
    ...input,
    ...(input.matrix ? { matrix: { ...input.matrix, armies: input.matrix.armies.map(set) } } : {}),
    ...(input.cells ? { cells: input.cells.map((c) => ({ ...c, army: set(c.army) })) } : {}),
  };
}

/** `--attempts n`: every campaign army of the spec (matrix and cells) gets `attempts` n (the default value is dropped). */
export function withAttempts(input: ExperimentInput, n: number): ExperimentInput {
  if (!Number.isInteger(n) || n < 1 || n > 200) throw new SpecError('--attempts needs a whole number from 1 to 200');
  const set = (a: ArmySource): ArmySource => (a.kind === 'campaign' ? normalizeArmy({ ...a, attempts: n }) : a);
  return {
    ...input,
    ...(input.matrix ? { matrix: { ...input.matrix, armies: input.matrix.armies.map(set) } } : {}),
    ...(input.cells ? { cells: input.cells.map((c) => ({ ...c, army: set(c.army) })) } : {}),
  };
}

export function armyLabel(a: ArmySource, playerProfile?: string): string {
  if (a.label) return a.label;
  switch (a.kind) {
    case 'chain':
      return a.chainDifficulty ? `chain(${a.chainDifficulty})` : 'chain';
    case 'fresh':
      return 'fresh';
    case 'synthetic': {
      const lv = typeof a.level === 'number' ? `L${a.level}` : `E${a.level.expectedOffset >= 0 ? '+' : ''}${a.level.expectedOffset}`;
      return `${lv}${a.promote ? `+${a.promote}` : ''}${a.gear ? `+g${a.gear.weaponUpgrade ?? 0}${a.gear.armorUpgrade ?? 0}` : ''}${a.patch?.length ? `+${a.patch.length}p` : ''}`;
    }
    case 'campaign':
    {
      const base = a.profile === (playerProfile ?? 'standard') ? 'campaign' : `campaign:${a.profile}`;
      const marks = [...(a.attempts !== undefined && a.attempts !== CAMPAIGN_ATTEMPTS ? [`t${a.attempts}`] : []), ...(a.haunts ? ['h'] : [])];
      return marks.length ? `${base}(${marks.join(',')})` : base;
    }
  }
}

/** The label of a cell: its own `label`, else `node/difficulty/player/army[/overrideLabel]`. */
export function cellLabel(c: CellSpec): string {
  return c.label ?? [c.node, c.difficulty, c.player.label, armyLabel(c.army, c.player.profile), ...(c.overrideLabel ? [c.overrideLabel] : [])].join('/');
}

/** The axis values of a cell, as display strings (`node`, `difficulty`, player label, `armyLabel`, override-set label). */
export function cellAxes(c: CellSpec): CellAxes {
  return { node: c.node, difficulty: c.difficulty, player: c.player.label, army: armyLabel(c.army, c.player.profile), ...(c.overrideLabel ? { overrides: c.overrideLabel } : {}) };
}

const asPlayer = (p: string | PlayerSpec): PlayerSpec => (typeof p === 'string' ? { label: p, profile: p } : p);

/** Matrix → cells, nodes × difficulties × players × armies × overrideSets, nodes slowest. `$player` in an army profile becomes the player's profile. */
export function expandMatrix(m: MatrixSpec): CellSpec[] {
  const cells: CellSpec[] = [];
  const sets = m.overrideSets?.length ? m.overrideSets : [undefined];
  for (const node of m.nodes)
    for (const diff of m.difficulties)
      for (const p of m.players.map(asPlayer))
        for (const a of m.armies)
          for (const set of sets) {
            // the player's own style fields go with it: the campaign that builds the army plays that player too
            const resolved: ArmySource = a.kind === 'campaign' && a.profile === '$player' ? { ...a, profile: p.profile ?? 'standard', ...(p.style && !a.style ? { style: p.style } : {}) } : a;
            cells.push({
              node,
              difficulty: diff,
              ...(m.death ? { death: m.death } : {}),
              player: p,
              army: resolved,
              ...(set ? { overrides: set.overrides.map(toOverride), overrideLabel: set.label } : {}),
              ...(m.flags ? { flags: m.flags } : {}),
              ...(m.leave ? { leave: m.leave } : {}),
              ...(m.promote ? { promote: m.promote } : {}),
            });
          }
  return cells;
}

/**
 * Spec file → resolved experiment: matrix cells first, then explicit cells; global overrides (the spec's, then `extra`, e.g. `--set`)
 * go in front of each cell's own; every override is parsed to its object form; labels are made unique (`#2` suffix) so a diff can pair cells.
 */
export function resolveExperiment(input: ExperimentInput, opts: { runs?: number; seed?: number; extra?: Array<Override | string> } = {}): ExperimentSpec {
  const global = [...(input.overrides ?? []), ...(opts.extra ?? [])].map(toOverride);
  const raw = [...(input.matrix ? expandMatrix(input.matrix) : []), ...(input.cells ?? [])];
  const seen = new Map<string, number>();
  const cells = raw.map((c0): CellSpec => {
    const c = { ...c0, army: normalizeArmy(c0.army) };
    const merged = [...global, ...(c.overrides ?? []).map(toOverride)];
    const out: CellSpec = { ...c, ...(merged.length ? { overrides: merged } : {}) };
    if (!merged.length) delete out.overrides;
    const base = cellLabel(out);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    out.label = n === 1 ? base : `${base}#${n}`;
    return out;
  });
  return {
    id: input.id,
    title: input.title,
    ...(input.note ? { note: input.note } : {}),
    seed: opts.seed ?? input.seed,
    runs: opts.runs ?? input.runs,
    ...(input.matrix ? { matrix: input.matrix } : {}),
    cells,
  };
}

/** JSON with sorted keys and without undefined: the same value always gives the same text (hash input). */
export function canonicalJson(x: unknown): string {
  const norm = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(norm);
    if (v && typeof v === 'object')
      return Object.fromEntries(
        Object.entries(v as Record<string, unknown>)
          .filter(([, val]) => val !== undefined)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([k, val]) => [k, norm(val)]),
      );
    return v;
  };
  return JSON.stringify(norm(x));
}

/** The cell spec as it enters a hash: without label, overrides in string form, defaults filled (`death`). */
export function cellKeyInput(c: CellSpec): unknown {
  const { label: _label, overrideLabel: _ol, overrides, ...rest } = c;
  return { ...rest, army: normalizeArmy(c.army), death: c.death ?? 'standard', overrides: (overrides ?? []).map((o) => ({ ...o })) };
}

export { parseOverride };
