/** PLACEHOLDER root of the Lage view (stage 1): mounts the old Übersicht, Spielertypen and Kampagne views. The Lage author replaces this file. */
import type { RunViewProps } from '../../shell/contract';
import { LegacyFrame } from '../../shell/legacy';
import { Campaign } from '../Campaign';
import { Overview } from '../Overview';
import { Strategies } from '../Strategies';

export function Lage(props: RunViewProps) {
  const { run, meta, experiments } = props;
  return (
    <LegacyFrame props={props} tabs={['uebersicht', 'strategien', 'kampagne']}>
      {(tab, route) => (tab === 'strategien' ? <Strategies route={route} exp={run.exp} meta={meta} list={experiments} /> : tab === 'kampagne' ? <Campaign route={route} exp={run.exp} meta={meta} /> : <Overview route={route} exp={run.exp} meta={meta} />)}
    </LegacyFrame>
  );
}
