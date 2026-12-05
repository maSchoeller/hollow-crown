/** PLACEHOLDER root of the Kampf view (stage 1): mounts the old Protokolle. The Kampf author replaces this file. */
import { EmptyState } from '../../ui/States';
import type { ViewProps } from '../../shell/contract';
import { LegacyFrame } from '../../shell/legacy';
import { Protocols } from '../Protocols';

export function Kampf(props: ViewProps) {
  const id = props.run?.id ?? props.route.run;
  if (!id) return <EmptyState title="Kein Lauf gewählt" />;
  return (
    <LegacyFrame props={props} tabs={['protokolle']}>
      {(_tab, route) => <Protocols route={route} expId={id} meta={props.meta} />}
    </LegacyFrame>
  );
}
