/**
 * Ursache: why is this cell off? Toolbar (mission, difficulty, player), the head with one sentence and four metrics, the lost battles, the closed
 * level-3 rows, and the inspector with "Nachbarn" and "Spielertypen". The root has no hooks; the parts that load data are their own components.
 */
import { useEffect } from 'preact/hooks';
import type { RoutePatch } from '../../model/route';
import { canonicalPatch, resolveSelection } from '../../model/ursache';
import type { RunViewProps } from '../../shell/contract';
import { InspectorSlot, ToolbarSlot } from '../../shell/slots';
import { URSACHE } from '../../strings/ursache';
import { Button } from '../../ui/Button';
import { EmptyState } from '../../ui/States';
import { Cause } from './Cause';
import { UrsacheToolbar } from './Toolbar';
import { UrsacheInspector } from './UrsacheInspector';
import './ursache.css';

/** Writes the selection the view fell back to into the address (every selection is a route), without a history entry. */
export function CanonicalRoute({ patch, navigate }: { patch: RoutePatch | undefined; navigate: RunViewProps['navigate'] }) {
  useEffect(() => {
    if (patch) navigate(patch, { replace: true });
  }, [patch?.mission, patch?.difficulty, patch?.player]);
  return null;
}

export function Ursache({ route, navigate, hrefFor, meta, experiments, run }: RunViewProps) {
  const r = resolveSelection(run.exp, run.axes, run.reference, route);
  const patch = canonicalPatch(r, route);
  const sel = r.selection;
  const info = r.info;
  return (
    <>
      <CanonicalRoute patch={patch} navigate={navigate} />
      <ToolbarSlot>
        <UrsacheToolbar r={r} meta={meta} navigate={(p) => navigate(p)} />
      </ToolbarSlot>
      {sel && info ? (
        <>
          <Cause exp={run.exp} info={info} sel={sel} meta={meta} experiments={experiments} hrefFor={hrefFor} />
          <InspectorSlot>
            <UrsacheInspector exp={run.exp} r={r} meta={meta} hrefFor={hrefFor} />
          </InspectorSlot>
        </>
      ) : (
        <EmptyState title={URSACHE.noCellAnyTitle} text={URSACHE.noCellAnyText} action={<Button variant="primary" onClick={() => navigate({ view: 'laeufe' })}>{URSACHE.toRuns}</Button>} />
      )}
    </>
  );
}
