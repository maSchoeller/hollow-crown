/** What the shell hands to every view root. The full description is in `labdesign/CONTRACT.md`. */
import type { ExperimentListEntry, LabMeta } from '../../../lab/balanceApi';
import type { ExperimentResult } from '../../../lab/balanceTypes';
import type { LabRoute, RoutePatch } from '../model/route';
import type { Axes } from '../pivot';

/** The run all views show: its list entry, the loaded data and the few facts every view needs. */
export interface ActiveRun {
  id: string;
  entry: ExperimentListEntry;
  exp: ExperimentResult;
  axes: Axes;
  /** the player the states follow (the traffic light's yardstick) */
  reference: string;
  /** content or engine changed since the run was computed */
  stale: boolean;
}

export interface ViewProps {
  route: LabRoute;
  /** `navigate({ mission: 'm1_5', difficulty: 'hard' })`: the current route with the patch applied; `{ replace: true }` keeps the history clean */
  navigate: (patch: RoutePatch, opts?: { replace?: boolean }) => void;
  /** the `#/...` address a patch leads to, for `<a href>` */
  hrefFor: (patch: RoutePatch) => string;
  meta: LabMeta;
  experiments: ExperimentListEntry[];
  /** the run of the route, loaded; undefined when the route has none or it is not (yet) available (only for views without `needsRun`) */
  run: ActiveRun | undefined;
}

/** Props of the views that need a run (Lage, Ursache): the shell shows loading, empty and error states, so `run` is always there. */
export type RunViewProps = ViewProps & { run: ActiveRun };
