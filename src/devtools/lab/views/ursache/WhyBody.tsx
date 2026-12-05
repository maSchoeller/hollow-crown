/** "Wer fällt und wann": the old Why analysis. Loads on open (the server replays the lost battles once and keeps the records). */
import { useEffect, useState } from 'preact/hooks';
import type { WhyResponse } from '../../../../lab/balanceApi';
import type { CellResult, ExperimentResult } from '../../../../lab/balanceTypes';
import { api } from '../../data';
import { num } from '../../format';
import { fallsByRound, isWeak, lostCount, whyLines } from '../../model/ursacheDetail';
import { WHY } from '../../strings/ursache';
import { EmptyState, ErrorState, LoadingState } from '../../ui/States';
import { Bars, RoundBars } from './Charts';

const cache = new Map<string, WhyResponse>();

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: WhyResponse };

/** The row body: nothing is asked of the server when no battle was lost. */
export function WhyBody({ exp, cell }: { exp: ExperimentResult; cell: CellResult }) {
  if (lostCount(cell) === 0) return <EmptyState title={WHY.emptyTitle} text={WHY.emptyText(cell.stats.arrived)} />;
  return <WhyLoaded exp={exp} cell={cell} />;
}

function WhyLoaded({ exp, cell }: { exp: ExperimentResult; cell: CellResult }) {
  const key = `${exp.spec.id}/${cell.key}/${exp.finishedAt}`;
  const [load, setLoad] = useState<Load>(() => (cache.has(key) ? { status: 'ready', data: cache.get(key)! } : { status: 'loading' }));
  const fetchIt = () => {
    setLoad({ status: 'loading' });
    api
      .why(exp.spec.id, cell.key)
      .then((data) => {
        cache.set(key, data);
        setLoad({ status: 'ready', data });
      })
      .catch((e: unknown) => setLoad({ status: 'error', message: e instanceof Error ? e.message : String(e) }));
  };
  useEffect(() => {
    if (cache.has(key)) setLoad({ status: 'ready', data: cache.get(key)! });
    else fetchIt();
  }, [key]);

  if (load.status === 'loading') return <LoadingState text={WHY.loading} />;
  if (load.status === 'error') return <ErrorState title={WHY.errorTitle} message={load.message} onRetry={fetchIt} />;
  const a = load.data.aggregate;
  const lost = load.data.lost ?? lostCount(cell);
  if (!a) return <EmptyState title={WHY.emptyTitle} text={WHY.emptyText(load.data.arrived ?? cell.stats.arrived)} />;
  const top = [...a.byRound].sort((x, y) => y.n - x.n)[0];
  return (
    <div class="uc-body">
      <ul class="uc-notes">
        {whyLines(a).map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <p class="t-caption t-muted">{WHY.recorded(a.recorded, lost)}</p>

      <h3 class="uc-h3">{WHY.byRound}</h3>
      <RoundBars dist={fallsByRound(a)} mark={top ? Number(top.key) : null} unit={WHY.roundUnit} subject={WHY.roundSubject} empty={WHY.roundEmpty} />

      <h3 class="uc-h3">{WHY.whoFalls}</h3>
      <Bars rows={a.whoFell.slice(0, 8).map((w) => ({ label: w.key, share: a.losses ? w.n / a.losses : 0, value: WHY.times(w.n) }))} />

      {a.byFoeClass.length > 0 && (
        <>
          <h3 class="uc-h3">{WHY.byFoe}</h3>
          <Bars rows={a.byFoeClass.slice(0, 6).map((w) => ({ label: w.key === '–' ? WHY.noFoe : w.key, share: a.losses ? w.n / a.losses : 0, value: WHY.times(w.n) }))} />
        </>
      )}

      {a.units.length > 0 && (
        <>
          <h3 class="uc-h3">{WHY.byUnit}</h3>
          <table class="uc-table">
            <thead>
              <tr>
                <th scope="col">{WHY.unit}</th>
                <th scope="col" class="uc-num">
                  {WHY.damage}
                </th>
                <th scope="col" class="uc-num">
                  {WHY.kills}
                </th>
                <th scope="col" class="uc-num">
                  {WHY.outIn}
                </th>
              </tr>
            </thead>
            <tbody>
              {a.units.map((u) => (
                <tr key={u.id}>
                  <th scope="row">
                    {u.name}
                    {isWeak(u.dealt, a.meanDealt) && (
                      <span class="uc-weak" title={WHY.weakNote}>
                        {' '}
                        · {WHY.weak}
                      </span>
                    )}
                  </th>
                  <td class="uc-num">{num(u.dealt, 1)}</td>
                  <td class="uc-num">{num(u.kills, 1)}</td>
                  <td class="uc-num">{WHY.outInRuns(u.outRuns, u.runs)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
