/**
 * The address of the lab. Every selection lives in the hash: `#/<view>/<run>?mission=..&difficulty=..&player=..&seed=..&from=..&<own keys>`.
 * Keys a view invents itself go to `extra` and survive navigation inside that view. The routes of the old lab redirect (see `parseRoute`). Pure.
 */
import type { Difficulty } from '../../../core';

export const VIEW_IDS = ['lage', 'ursache', 'versuch', 'kampf', 'laeufe'] as const;
export type ViewId = (typeof VIEW_IDS)[number];
export const DEFAULT_VIEW: ViewId = 'lage';

export interface LabRoute {
  view: ViewId;
  /** experiment id: the run all views show */
  run?: string;
  mission?: string;
  difficulty?: Difficulty;
  player?: string;
  /** the seed of one battle (Kampf) */
  seed?: number;
  /** the view the user came from (Esc in Kampf goes back there) */
  from?: ViewId;
  /** keys owned by the view (`mode`, `cell`, `base`, ...), plain strings */
  extra: Record<string, string>;
}

/** What `navigate` takes: any part of a route. `extra`, when given, replaces the old extra keys. */
export type RoutePatch = Partial<Omit<LabRoute, 'extra'>> & { extra?: Record<string, string>; /** selections to remove */ clear?: Array<'run' | 'mission' | 'difficulty' | 'player' | 'seed' | 'from'> };

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'normal', 'hard'];
const isView = (s: string | undefined): s is ViewId => !!s && (VIEW_IDS as readonly string[]).includes(s);
const isDifficulty = (s: string | undefined): s is Difficulty => !!s && (DIFFICULTIES as readonly string[]).includes(s);
const RESERVED = new Set(['mission', 'difficulty', 'player', 'seed', 'from']);

export interface ParsedRoute {
  route: LabRoute;
  /** set when the hash was an old route or not canonical: the router replaces the address with this */
  redirect?: string;
}

/** Where each old tab lives now, and what it carries over. */
const OLD_HOMES: Record<string, (args: string[]) => Partial<LabRoute>> = {
  uebersicht: (a) => ({ view: 'lage', ...(a[0] ? { run: a[0] } : {}) }),
  strategien: (a) => ({ view: 'lage', ...(a[0] ? { run: a[0] } : {}) }),
  kampagne: (a) => ({ view: 'lage', ...(a[0] ? { run: a[0] } : {}), extra: { mode: 'kampagne' } }),
  'stufen-kurve': (a) => ({ view: 'ursache', ...(a[0] ? { run: a[0] } : {}) }),
  stellschrauben: (a) => ({ view: 'versuch', ...(a[0] ? { run: a[0] } : {}), ...(a[1] ? { extra: { base: a[1] } } : {}) }),
  protokoll: (a) => ({ view: 'kampf', ...(a[0] ? { run: a[0] } : {}), ...(a[1] ? { extra: { cell: a[1] } } : {}), ...(a[2] !== undefined && Number.isFinite(Number(a[2])) ? { seed: Number(a[2]) } : {}) }),
};
OLD_HOMES.protokolle = OLD_HOMES.protokoll!;

export function parseRoute(hash: string): ParsedRoute {
  const [path = '', qs = ''] = hash.replace(/^#\/?/, '').split('?');
  const [slug = '', ...args] = path.split('/').filter(Boolean).map(safeDecode);
  const q = new URLSearchParams(qs);
  const route: LabRoute = { view: DEFAULT_VIEW, extra: {} };
  const old = OLD_HOMES[slug];
  if (isView(slug)) {
    route.view = slug;
    if (args[0]) route.run = args[0];
  } else if (old) {
    const home = old(args);
    Object.assign(route, { ...home, extra: { ...(home.extra ?? {}) } });
  }
  const mission = q.get('mission');
  if (mission) route.mission = mission;
  const difficulty = q.get('difficulty') ?? undefined;
  if (isDifficulty(difficulty)) route.difficulty = difficulty;
  const player = q.get('player');
  if (player) route.player = player;
  const seed = q.get('seed');
  if (seed !== null && seed !== '' && Number.isFinite(Number(seed))) route.seed = Number(seed);
  const from = q.get('from') ?? undefined;
  if (isView(from)) route.from = from;
  if (slug === 'stufen-kurve') {
    // the old level curve named its cell by `node` and `diff`
    const node = q.get('node');
    if (node && !route.mission) route.mission = node;
    const diff = q.get('diff') ?? undefined;
    if (isDifficulty(diff) && !route.difficulty) route.difficulty = diff;
  }
  q.forEach((v, k) => {
    if (slug === 'stufen-kurve' && (k === 'node' || k === 'diff')) return;
    if (!RESERVED.has(k) && v !== '') route.extra[k] = v;
  });
  const canonical = buildRoute(route);
  return old || canonical !== normalise(hash) ? { route, redirect: canonical } : { route };
}

const normalise = (h: string): string => (h.startsWith('#') ? h : `#${h}`);

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function buildRoute(r: LabRoute): string {
  const q = new URLSearchParams();
  if (r.mission) q.set('mission', r.mission);
  if (r.difficulty) q.set('difficulty', r.difficulty);
  if (r.player) q.set('player', r.player);
  if (r.seed !== undefined) q.set('seed', String(r.seed));
  if (r.from) q.set('from', r.from);
  for (const k of Object.keys(r.extra).sort()) if (!RESERVED.has(k) && r.extra[k] !== '') q.set(k, r.extra[k]!);
  const path = [r.view, ...(r.run ? [r.run] : [])].map(encodeURIComponent).join('/');
  const qs = q.toString();
  return `#/${path}${qs ? `?${qs}` : ''}`;
}

/**
 * The route after `patch`. Selections (run, mission, difficulty, player) carry over to another view; `seed`, `from` and the view's own
 * keys do not, unless the patch names them. `clear` removes selections.
 */
export function applyPatch(cur: LabRoute, patch: RoutePatch): LabRoute {
  const viewChanges = patch.view !== undefined && patch.view !== cur.view;
  const next: LabRoute = { ...cur, extra: viewChanges ? {} : { ...cur.extra } };
  if (viewChanges) {
    delete next.seed;
    delete next.from;
  }
  const { extra, clear, ...rest } = patch;
  for (const [k, v] of Object.entries(rest)) if (v !== undefined) (next as unknown as Record<string, unknown>)[k] = v;
  if (extra) next.extra = { ...extra };
  for (const k of clear ?? []) delete next[k];
  return next;
}
