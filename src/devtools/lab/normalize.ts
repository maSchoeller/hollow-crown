/** Reading old experiment files: cells that predate `axes` get them from their spec; a file that cannot be read says so. Pure. */
import type { CellResult, ExperimentResult } from '../../lab/balanceTypes';
import { cellAxes } from '../../lab/balanceSpec';

const OLD = 'Altes Datenformat';
export const isOldFormatMessage = (m: string): boolean => m.startsWith(OLD);

export class OldFormatError extends Error {
  constructor() {
    super(`${OLD}: dieser Lauf stammt aus einer früheren Version des Labors und lässt sich nicht lesen. Bitte neu rechnen.`);
  }
}

/** Fills missing `axes` from `spec`; throws `OldFormatError` when a cell has neither axes nor a usable spec or verdict. */
export function normalizeExperiment(exp: ExperimentResult): ExperimentResult {
  if (!Array.isArray(exp.cells)) throw new OldFormatError();
  if (exp.cells.every((c) => c.axes)) return exp;
  const cells = exp.cells.map((c): CellResult => {
    if (c.axes) return c;
    if (!c.spec || !c.verdict || !c.stats) throw new OldFormatError();
    try {
      return { ...c, axes: cellAxes(c.spec) };
    } catch {
      throw new OldFormatError();
    }
  });
  return { ...exp, cells };
}
