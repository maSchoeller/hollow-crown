/** Which run the lab shows. Pure. */
import { DEFAULT_RUN_ID } from './constants';

/** The run asked for by the route, else the last one used, else `overview`, else the newest (the list is newest first). */
export function chooseRun(asked: string | undefined, stored: string | null | undefined, list: Array<{ id: string }>): string | undefined {
  if (asked) return asked;
  return [stored, DEFAULT_RUN_ID, list[0]?.id].find((id): id is string => !!id && list.some((e) => e.id === id));
}

/** Age of a run in whole days, from its finish time and `now` (a clock reading the caller passes in). */
export const ageInDays = (finishedAt: string, now: number): number => Math.max(0, Math.floor((now - Date.parse(finishedAt)) / 86_400_000));
