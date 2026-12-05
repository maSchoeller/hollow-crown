/** Where a finding row leads. Pure. */
import type { RoutePatch } from './route';
import type { Finding } from './findings';

/**
 * One affected cell opens Ursache for it; several select the first (the worst) one on the matrix, so the inspector tells why;
 * a stale run leads to Läufe, where it can be recomputed. Selections (player, mode) carry over by the route itself.
 */
export function findingPatch(f: Finding): RoutePatch {
  const first = f.cells[0];
  if (!first) return { view: 'laeufe' };
  const cell = { mission: first.mission, difficulty: first.difficulty };
  return f.cells.length === 1 ? { view: 'ursache', ...cell } : cell;
}
