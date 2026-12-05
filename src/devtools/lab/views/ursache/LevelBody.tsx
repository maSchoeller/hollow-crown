/** "Stufen-Kurve": the measured curve of the mission, or the button that measures it. */
import { useState } from 'preact/hooks';
import { isFinished, type ExperimentListEntry, type LabMeta } from '../../../../lab/balanceApi';
import type { Difficulty } from '../../../../core';
import { api, experimentResource, jobsResource, pollSoon, useResource } from '../../data';
import { pct, pctRange } from '../../format';
import { levelCurve, levelText, sweepId, sweepRange } from '../../model/ursacheLevel';
import { LEVEL_SWEEP_RUNS } from '../../model/constants';
import { missionName } from '../../model/labels';
import { DIFFICULTY_LABEL, STATE_WORD, WORD } from '../../strings/shared';
import { LEVEL } from '../../strings/ursache';
import { Button } from '../../ui/Button';
import { Glyph } from '../../ui/Glyph';
import { EmptyState, ErrorState, LoadingState } from '../../ui/States';
import { LevelChart } from './LevelChart';

export function LevelBody({ mission, difficulty, experiments, meta }: { mission: string; difficulty: Difficulty; experiments: ExperimentListEntry[]; meta: LabMeta }) {
  const id = sweepId(mission);
  if (!experiments.some((e) => e.id === id)) return <SweepMissing mission={mission} meta={meta} />;
  return <SweepLoaded id={id} mission={mission} difficulty={difficulty} meta={meta} />;
}

function SweepLoaded({ id, mission, difficulty, meta }: { id: string; mission: string; difficulty: Difficulty; meta: LabMeta }) {
  const res = useResource(experimentResource(id));
  if (res.status === 'error' && !res.data) return <ErrorState title={LEVEL.errorTitle} message={res.error ?? ''} onRetry={res.reload} />;
  if (!res.data) return <LoadingState text={LEVEL.loading} />;
  const curve = levelCurve(res.data, mission, difficulty);
  if (!curve) return <EmptyState title={LEVEL.noPointsTitle} text={LEVEL.noPointsText} action={<SweepStarter mission={mission} />} />;
  const title = LEVEL.chartTitle(missionName(meta, mission), DIFFICULTY_LABEL[difficulty]);
  return (
    <div class="uc-body">
      <p>{curve.sentence}</p>
      {curve.points.length > 0 && <LevelChart curve={curve} title={title} />}
      {curve.points.some((p) => p.clamped) && <p class="t-caption t-muted">{LEVEL.limitedNote}</p>}
      {curve.points.length > 0 && (
        <table class="uc-table">
          <thead>
            <tr>
              <th scope="col">{LEVEL.tableLevel}</th>
              <th scope="col" class="uc-num">
                {LEVEL.tableWins}
              </th>
              <th scope="col" class="uc-num">
                {LEVEL.tableInterval}
              </th>
              <th scope="col">{LEVEL.tableState}</th>
            </tr>
          </thead>
          <tbody>
            {curve.points.map((p) => (
              <tr key={p.level}>
                <th scope="row">
                  {levelText(p.level)}
                  {p.clamped && <span class="t-muted"> ({LEVEL.limited})</span>}
                </th>
                <td class="uc-num">{pct(p.win)}</td>
                <td class="uc-num">{pctRange(p.lo, p.hi)}</td>
                <td>
                  <span class="uc-state">
                    <Glyph state={p.state.key} {...(p.state.lean ? { lean: p.state.lean } : {})} size={16} label={false} />
                    {STATE_WORD[p.state.key]}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function SweepMissing({ mission, meta }: { mission: string; meta: LabMeta }) {
  const expected = meta.nodes.find((n) => n.id === mission)?.expectedLevel ?? 1;
  const { from, to } = sweepRange(expected);
  return <EmptyState title={LEVEL.missingTitle} text={LEVEL.missingText(from, to)} action={<SweepStarter mission={mission} />} />;
}

/** Starts the level-sweep measurement of the mission and shows its progress right where the button was. */
function SweepStarter({ mission }: { mission: string }) {
  const jobs = useResource(jobsResource);
  const [jobId, setJobId] = useState<string | undefined>();
  const [error, setError] = useState('');
  const job = jobId ? jobs.data?.find((j) => j.id === jobId) : undefined;
  const active = !!jobId && !error && (!job || !isFinished(job.state));
  const p = job?.progress;
  const percent = p && p.total ? Math.round((p.done / p.total) * 100) : 0;
  const start = () => {
    setError('');
    api
      .run({ preset: 'level-sweep', node: mission, runs: LEVEL_SWEEP_RUNS })
      .then((j) => {
        setJobId(j.id);
        pollSoon();
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  };
  const failed = job?.state === 'failed' ? (job.error ?? '') : error;
  return (
    <div class="uc-starter">
      {active ? (
        <div class="uc-starter-run" role="status" aria-live="polite">
          <progress class="uc-progress" max={100} {...(job?.state === 'running' && p ? { value: percent } : {})} aria-label={LEVEL.progress(percent)} />
          <span class="t-caption t-muted">{job?.state === 'queued' ? LEVEL.waiting(job.position ?? 1) : job?.state === 'running' && p ? LEVEL.progress(percent) : LEVEL.starting}</span>
          {job && (
            <Button variant="text" onClick={() => void api.cancel(job.id).then(pollSoon, (e: unknown) => setError(e instanceof Error ? e.message : String(e)))}>
              {WORD.cancel}
            </Button>
          )}
        </div>
      ) : (
        <Button variant="primary" onClick={start}>
          {LEVEL.start}
        </Button>
      )}
      {failed && (
        <p class="t-caption uc-error" role="alert">
          {LEVEL.failed(failed)}
        </p>
      )}
    </div>
  );
}
