/** PLACEHOLDER root of the Ursache view (stage 1): mounts the old Stufen-Kurve. The Ursache author replaces this file. */
import type { RunViewProps } from '../../shell/contract';
import { LegacyFrame } from '../../shell/legacy';
import { LevelCurve } from '../LevelCurve';

export function Ursache(props: RunViewProps) {
  return (
    <LegacyFrame props={props} tabs={['stufen-kurve']}>
      {(_tab, route) => <LevelCurve route={route} list={props.experiments} meta={props.meta} />}
    </LegacyFrame>
  );
}
