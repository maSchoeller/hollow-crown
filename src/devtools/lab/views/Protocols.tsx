/** "Protokolle": choose experiment, cell and run; the BattleRecord is recorded on demand and shown in the 2D viewer. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { LabMeta } from '../../../lab/balanceApi';
import type { BattleRecord, CellResult, ExperimentResult } from '../../../lab/balanceTypes';
import { api, experimentResource, useResource } from '../data';
import { pct } from '../format';
import { StatusBadge } from '../Legend';
import { playerLabel } from '../pivot';
import { Viewer } from '../protocol/Viewer';
import { OUT, P } from '../protocol/text';
import { href, navigate, withQuery, type Route } from '../router';
import { cellStatus } from '../status';
import { armyName, T } from '../text';
import './protocols.css';
import { Why } from './Why';

const records = new Map<string, BattleRecord>();
const recKey = (exp: ExperimentResult, cell: string, seed: number) => `${exp.spec.id}/${exp.finishedAt}/${cell}/${seed}`;

type Load = { status: 'idle' } | { status: 'loading'; seed: number } | { status: 'ready'; rec: BattleRecord } | { status: 'error'; error: string };

function useRecord(exp: ExperimentResult | undefined, cellKey: string | undefined, seed: number | undefined): { load: Load; retry: () => void } {
  const [load, setLoad] = useState<Load>({ status: 'idle' });
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!exp || !cellKey || seed === undefined) return void setLoad({ status: 'idle' });
    const k = recKey(exp, cellKey, seed);
    const hit = records.get(k);
    if (hit) return void setLoad({ status: 'ready', rec: hit });
    let live = true;
    setLoad({ status: 'loading', seed });
    api
      .record(exp.spec.id, cellKey, seed)
      .then((rec) => {
        records.set(k, rec);
        if (live) setLoad({ status: 'ready', rec });
      })
      .catch((e: unknown) => live && setLoad({ status: 'error', error: e instanceof Error ? e.message : String(e) }));
    return () => {
      live = false;
    };
  }, [exp?.spec.id, exp?.finishedAt, cellKey, seed, n]);
  return { load, retry: () => setN((x) => x + 1) };
}

function CellPicker({ exp, meta, cellKey, route }: { exp: ExperimentResult; meta: LabMeta; cellKey: string | undefined; route: Route }) {
  const [q, setQ] = useState('');
  const cellText = (c: ExperimentResult['cells'][number]) => `${c.axes.node} · ${T.difficulty[c.axes.difficulty]} · ${playerLabel(meta, c.axes.player)} · ${armyName(c.axes.army)}${c.axes.overrides ? ` · ${c.axes.overrides}` : ''}`;
  const cells = useMemo(() => exp.cells.filter((c) => c.stats.arrived > 0 && `${c.label} ${cellText(c)}`.toLowerCase().includes(q.toLowerCase())), [exp, q]);
  return (
    <div class="ppick">
      <label class="field">
        {P.pickCell} ({exp.cells.filter((c) => c.stats.arrived > 0).length})
        <input type="search" value={q} placeholder="Filter, z. B. m1_1 normal" onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
      </label>
      <ul class="pcells" aria-label={P.pickCell}>
        {cells.map((c) => {
          const st = cellStatus(c);
          const on = c.key === cellKey;
          return (
            <li key={c.key}>
              <a class={`pcell${on ? ' pcell-on' : ''}`} href={href('protokolle', [exp.spec.id, c.key], route.query.lost ? { lost: route.query.lost } : {})} aria-current={on ? 'true' : undefined}>
                <span class="pcell-label" title={c.label}>{cellText(c)}</span>
                <span class="pcell-meta">
                  {pct(c.stats.winRate)} · <StatusBadge status={st.key} small />
                </span>
              </a>
            </li>
          );
        })}
        {!cells.length && <li class="muted small">Keine Zelle passt.</li>}
      </ul>
      <p class="muted small">{playerLabel(meta, meta.referenceProfile)} ist der Referenz-Spielertyp.</p>
    </div>
  );
}

function RunList({ exp, cell, seed, route }: { exp: ExperimentResult; cell: CellResult; seed: number | undefined; route: Route }) {
  const onlyLost = route.query.lost === '1';
  const rows = cell.runs.filter((r) => r.outcome !== 'notArrived' && (!onlyLost || r.outcome !== 'victory'));
  const lostN = cell.runs.filter((r) => r.outcome !== 'victory' && r.outcome !== 'notArrived').length;
  return (
    <div class="pruns">
      <div class="pruns-head">
        <h3>
          {P.runs} <span class="muted small">({rows.length})</span>
        </h3>
        <label class="check">
          <input type="checkbox" checked={onlyLost} onChange={(e) => navigate(withQuery(route, { lost: (e.target as HTMLInputElement).checked ? '1' : '' }))} />
          {P.onlyLost}
        </label>
      </div>
      {lostN > 0 && (
        <a class="btn btn-small" href={href('protokolle', [exp.spec.id, cell.key], { why: '1' })}>
          {P.why} ({lostN} verloren)
        </a>
      )}
      {rows.length ? (
        <table class="table ptable pruntable">
          <thead>
            <tr>
              <th>Seed</th>
              <th>Ergebnis</th>
              <th class="num">Runden</th>
              <th class="num">Niederg.</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.seed} class={`${r.outcome === 'victory' ? '' : 'run-lost'}${r.seed === seed ? ' prun-on' : ''}`}>
                <td>
                  <a href={href('protokolle', [exp.spec.id, cell.key, String(r.seed)], route.query.lost ? { lost: route.query.lost } : {})} aria-current={r.seed === seed ? 'true' : undefined}>
                    {r.seed}
                  </a>
                </td>
                <td>{OUT[r.outcome]}</td>
                <td class="num">{r.turns}</td>
                <td class="num">{r.downs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p class="muted">{onlyLost ? P.noLost : P.noRuns}</p>
      )}
    </div>
  );
}

export function Protocols({ route, expId, meta }: { route: Route; expId: string; meta: LabMeta }) {
  const res = useResource(experimentResource(expId));
  const exp = res.data;
  const cellKey = route.args[1];
  const seedArg = route.args[2] !== undefined ? Number(route.args[2]) : undefined;
  const cell = exp?.cells.find((c) => c.key === cellKey);
  const seed = cell && seedArg !== undefined && cell.runs.some((r) => r.seed === seedArg && r.outcome !== 'notArrived') ? seedArg : undefined;
  const { load, retry } = useRecord(exp, cell?.key, seed);
  const showWhy = route.query.why === '1' && !!cell;

  if (res.status === 'error' && !exp)
    return (
      <div class="state state-error" role="alert">
        <h2>Das hat nicht geklappt</h2>
        <p>{res.error}</p>
      </div>
    );
  if (!exp) return <div class="state" aria-busy="true"><p>{T.loading}</p></div>;

  // `f` in the URL is the frame as the label counts it (1-based): ?f=94 is "Bild 94 von …"
  const initialFrame = Math.max(0, (Number(route.query.f ?? 1) || 1) - 1);
  const writeFrame = (i: number) => {
    // the frame is part of the URL, but stepping does not fill the history
    const h = withQuery(parseNow(), { f: i ? String(i + 1) : '' });
    if (location.hash !== h) history.replaceState(null, '', h);
  };

  return (
    <div class="protocols">
      <aside class="pside">
        <CellPicker exp={exp} meta={meta} cellKey={cell?.key} route={route} />
        {cell && <RunList exp={exp} cell={cell} seed={seed} route={route} />}
      </aside>
      <section class="pmain">
        {showWhy && cell ? (
          <Why exp={exp} cell={cell} />
        ) : load.status === 'ready' && seed !== undefined ? (
          <Viewer rec={load.rec} initial={initialFrame} onFrame={writeFrame} />
        ) : load.status === 'loading' ? (
          <div class="state" aria-busy="true" role="status">
            <h2>{P.recordingFor(load.seed)}</h2>
            <progress aria-label="Aufzeichnen" />
            <p>{P.recording}</p>
          </div>
        ) : load.status === 'error' ? (
          <div class="state state-error" role="alert">
            <h2>{P.recordFailed}</h2>
            <p>{load.error}</p>
            <button type="button" class="btn" onClick={retry}>
              {T.retry}
            </button>
          </div>
        ) : (
          <div class="state state-empty">
            <h2>{P.title}</h2>
            <p>{cell ? P.empty : P.intro}</p>
            {cell && seedArg !== undefined && seed === undefined && <p class="error">Seed {seedArg} gibt es in dieser Zelle nicht.</p>}
          </div>
        )}
      </section>
    </div>
  );
}

import { parseHash } from '../router';
const parseNow = (): Route => parseHash(location.hash);
