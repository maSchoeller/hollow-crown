/** PLACEHOLDER root of the Versuch view (stage 1): mounts the old Stellschrauben A/B. The Versuch author replaces this file. */
import type { ViewProps } from '../../shell/contract';
import { LegacyFrame } from '../../shell/legacy';
import { AB } from '../AB';

export function Versuch(props: ViewProps) {
  return (
    <LegacyFrame props={props} tabs={['stellschrauben']}>
      {(_tab, route) => <AB route={route} meta={props.meta} list={props.experiments} />}
    </LegacyFrame>
  );
}
