/** PLACEHOLDER root of the Läufe view (stage 1): the list of saved runs and the running job. The Läufe author replaces this file. */
import { isFinished } from '../../../../lab/balanceApi';
import { api, jobsResource, pollSoon, useResource } from '../../data';
import { dateTime } from '../../format';
import { isStale } from '../../pivot';
import type { ViewProps } from '../../shell/contract';
import { ToolbarSlot } from '../../shell/slots';
import { WORD } from '../../strings/shared';
import { Button } from '../../ui/Button';
import { ListRow } from '../../ui/ListRow';
import { EmptyState } from '../../ui/States';

export function Laeufe({ experiments, meta, run, hrefFor }: ViewProps) {
  const jobs = useResource(jobsResource);
  const active = (jobs.data ?? []).filter((j) => j.kind === 'run' && !isFinished(j.state));
  return (
    <>
      <ToolbarSlot>
        <span class="t-title">{WORD.runs}</span>
      </ToolbarSlot>
      {active.map((j) => (
        <ListRow
          key={j.id}
          chevron={false}
          title={j.title}
          subtitle={j.state === 'queued' ? 'wartet' : j.progress ? `Zelle ${j.progress.cellsDone} von ${j.progress.cellsTotal}` : 'startet'}
          trailing={
            <Button variant="text" onClick={() => void api.cancel(j.id).then(pollSoon)}>
              {WORD.cancel}
            </Button>
          }
        />
      ))}
      {!experiments.length && <EmptyState title="Noch kein Lauf gespeichert" />}
      {experiments.map((e) => (
        <ListRow key={e.id} href={hrefFor({ run: e.id, view: 'lage' })} selected={e.id === run?.id} title={e.id} subtitle={`${e.cells} Zellen × ${e.runs} Läufe · ${dateTime(e.finishedAt)}`} trailing={isStale(e, meta) ? 'veraltet' : 'aktuell'} />
      ))}
    </>
  );
}
