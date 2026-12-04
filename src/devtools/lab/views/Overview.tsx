/** "Übersicht": traffic-light heatmap, missions x difficulties, win rate with interval; click a tile for the mission detail. */
import { useMemo } from 'preact/hooks';
import type { LabMeta } from '../../../lab/balanceApi';
import type { CellResult, ExperimentResult } from '../../../lab/balanceTypes';
import { IntervalBar } from '../charts/IntervalBar';
import { downs, num, pct, pctRange, plural } from '../format';
import { Legend, StatusBadge } from '../Legend';
import { axesOf, findCell, missionRows, playerLabel, referencePlayer, type Pick } from '../pivot';
import { navigate, withQuery, type Route } from '../router';
import { cellStatus, statusInfo, STATUS_ORDER, type StatusKey } from '../status';
import { GLOSSARY, T } from '../text';
import { Term } from '../Tip';
import { CellDetail } from './CellDetail';
import './overview.css';

function Flags({ cell }: { cell: CellResult }) {
  const f = cell.verdict.flags;
  const items: Array<[string, string]> = [];
  if (f.includes('lordDown:high')) items.push(['Lord-Fall', 'Ein Lord fällt in vielen gewonnenen Läufen (knapp gewonnen)']);
  if (f.includes('downs:high')) items.push(['viele Niederg.', 'Zu viele Niedergestreckte je Lauf']);
  if (f.includes('downs:low')) items.push(['kaum Niederg.', 'Zu wenige Niedergestreckte je Lauf']);
  if (f.includes('arrival:low')) items.push(['wenig angekommen', 'Viele Läufe haben die Mission nie erreicht']);
  if (f.includes('timeouts')) items.push(['Zeitgrenze', 'Läufe ohne Ergebnis']);
  return (
    <>
      {items.map(([t, title]) => (
        <span key={t} class="flag" title={title}>
          ⚑ {t}
        </span>
      ))}
    </>
  );
}

function Tile({ cell, route, selected }: { cell: CellResult | undefined; route: Route; selected: boolean }) {
  if (!cell) return <div class="tile tile-empty">nicht gelaufen</div>;
  const st = cellStatus(cell);
  const s = cell.stats;
  const text = `${T.difficulty[cell.axes.difficulty]}: ${st.phrase}, Siegquote ${s.arrived ? pct(s.winRate) : 'keine Daten'}`;
  const doubt = st.uncertain && (st.key === 'tooHard' || st.key === 'tooEasy');
  return (
    <a class={`tile st-${st.key}${doubt ? ' tile-doubt' : ''}${selected ? ' tile-selected' : ''}`} href={withQuery(route, { cell: cell.key })} aria-label={text} aria-current={selected ? 'true' : undefined}>
      <div class="tile-top">
        <span class="tile-win">{s.arrived ? pct(s.winRate) : '–'}</span>
        <StatusBadge status={st.key} uncertain={st.uncertain} small />
      </div>
      {st.reason && <div class="tile-reason">wegen: {st.reason}</div>}
      {s.arrived > 0 && <IntervalBar rate={s.winRate} ci={s.winCI} {...(cell.verdict.corridor.winMin !== undefined ? { winMin: cell.verdict.corridor.winMin } : {})} {...(cell.verdict.corridor.winMax !== undefined ? { winMax: cell.verdict.corridor.winMax } : {})} />}
      <div class="tile-meta">
        <span>{s.arrived ? `${pctRange(s.winCI[0], s.winCI[1])} · ${s.arrived} von ${s.n} angekommen` : `0 von ${s.n} Läufen angekommen`}</span>
        <span>{s.arrived ? `${downs(s.downsAvg)} niedergestreckt` : ''}</span>
      </div>
      <div class="tile-flags">
        <Flags cell={cell} />
      </div>
    </a>
  );
}

/** Compact "alle Spieler" tile: one row per player; only the reference row is coloured. */
function MultiTile({ cells, players, reference, route, selected, meta }: { cells: Array<CellResult | undefined>; players: string[]; reference: string; route: Route; selected: string; meta: LabMeta | undefined }) {
  return (
    <div class="tile tile-multi">
      {players.map((p, i) => {
        const c = cells[i];
        if (!c) return <div key={p} class="mrow mrow-empty">{playerLabel(meta, p)}: nicht gelaufen</div>;
        const st = cellStatus(c);
        const isRef = p === reference;
        return (
          <a key={p} class={`mrow${isRef ? ` mrow-ref st-${st.key}` : ''}${selected === c.key ? ' tile-selected' : ''}`} href={withQuery(route, { cell: c.key })} aria-label={`${playerLabel(meta, p)}: ${st.phrase}, ${c.stats.arrived ? pct(c.stats.winRate) : 'keine Daten'}`}>
            <span class="mrow-name">{playerLabel(meta, p)}{isRef ? ' (Referenz)' : ''}</span>
            <span class="mrow-win">{c.stats.arrived ? pct(c.stats.winRate) : '–'}</span>
            <span class="mrow-bar">
              {c.stats.arrived > 0 && <IntervalBar rate={c.stats.winRate} ci={c.stats.winCI} {...(c.verdict.corridor.winMin !== undefined ? { winMin: c.verdict.corridor.winMin } : {})} {...(c.verdict.corridor.winMax !== undefined ? { winMax: c.verdict.corridor.winMax } : {})} width={120} />}
            </span>
            <span class="mrow-st" title={st.word}>
              <span aria-hidden="true">{st.icon}</span> {st.word}
              {st.uncertain && (st.key === 'tooHard' || st.key === 'tooEasy') ? ' ?' : ''}
            </span>
          </a>
        );
      })}
    </div>
  );
}

export function Overview({ route, exp, meta }: { route: Route; exp: ExperimentResult; meta: LabMeta | undefined }) {
  const axes = useMemo(() => axesOf(exp), [exp]);
  const rows = missionRows(axes, meta);
  const reference = referencePlayer(axes, meta);
  const q = route.query;
  const choose = (list: string[], asked: string | undefined, fallback: string): string => (asked !== undefined && list.includes(asked) ? asked : fallback);
  const player = choose(axes.players, q.player, reference);
  const army = choose(axes.armies, q.army, axes.armies[0]!);
  const ov = choose(axes.overrides, q.ov, axes.overrides[0]!);
  const all = q.mode === 'alle' && axes.players.length > 1;
  const playersOrdered = [reference, ...axes.players.filter((p) => p !== reference)];
  const pick = (node: string, difficulty: Pick['difficulty'], p: string): CellResult | undefined => findCell(exp, { node, difficulty, player: p, army, overrides: ov });
  const selected = exp.cells.find((c) => c.key === q.cell);

  // status counts of the coloured player, per difficulty, as a one-glance summary
  const counts = axes.difficulties.map((d) => {
    const n = new Map<StatusKey, number>();
    for (const r of rows) {
      const c = pick(r.id, d, all ? reference : player);
      if (c) n.set(cellStatus(c).key, (n.get(cellStatus(c).key) ?? 0) + 1);
    }
    return { d, n };
  });
  const seeds = `Seeds ${exp.spec.seed}–${exp.spec.seed + exp.spec.runs - 1}`;
  const set = (patch: Record<string, string>) => navigate(withQuery(route, { ...patch, cell: '' }));

  return (
    <div class={`overview${selected ? ' with-drawer' : ''}`}>
      <div class="overview-main">
        <div class="toolbar">
          <div class="toolbar-group" role="group" aria-label="Darstellung">
            <button type="button" class={`seg${!all ? ' seg-on' : ''}`} onClick={() => set({ mode: '' })} aria-pressed={!all}>
              Ein Spieler
            </button>
            <button type="button" class={`seg${all ? ' seg-on' : ''}`} disabled={axes.players.length < 2} onClick={() => set({ mode: 'alle' })} aria-pressed={all}>
              Alle Spieler
            </button>
          </div>
          {!all && axes.players.length > 1 && (
            <label class="field">
              Spieler
              <select value={player} onChange={(e) => set({ player: (e.target as HTMLSelectElement).value })}>
                {axes.players.map((p) => (
                  <option key={p} value={p}>
                    {playerLabel(meta, p)}
                    {p === reference ? ' (Referenz)' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {axes.armies.length > 1 && (
            <label class="field">
              Armee
              <select value={army} onChange={(e) => set({ army: (e.target as HTMLSelectElement).value })}>
                {axes.armies.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </label>
          )}
          {axes.overrides.length > 1 && (
            <label class="field">
              Variante
              <select value={ov} onChange={(e) => set({ ov: (e.target as HTMLSelectElement).value })}>
                {axes.overrides.map((a) => (
                  <option key={a} value={a}>
                    {a || 'ohne'}
                  </option>
                ))}
              </select>
            </label>
          )}
          <span class="toolbar-note muted">
            Ampel misst den <Term text={GLOSSARY.reference}>Durchschnittsspieler</Term>
            {!all && player !== reference ? <strong> (gerade gezeigt: {playerLabel(meta, player)})</strong> : ''} · <Term text={GLOSSARY.runs}>{plural(exp.spec.runs, 'Lauf', 'Läufe')}</Term> je Zelle · {seeds}
          </span>
        </div>
        <Legend />

        <div class="heat" style={{ gridTemplateColumns: `minmax(190px, 0.9fr) repeat(${axes.difficulties.length}, minmax(${all ? 300 : 210}px, 1fr))` }} role="grid" aria-label="Siegquote je Mission und Schwierigkeit">
          <div class="heat-corner" role="columnheader">
            Mission
          </div>
          {counts.map(({ d, n }) => (
            <div key={d} class="heat-col" role="columnheader">
              <strong>{T.difficulty[d]}</strong>
              <span class="heat-counts">
                {STATUS_ORDER.filter((k) => n.get(k)).map((k) => (
                  <span key={k} class={`count st-${k}`} title={`${n.get(k)} Missionen: ${statusInfo(k).word}`}>
                    {n.get(k)}× {statusInfo(k).word}
                  </span>
                ))}
              </span>
            </div>
          ))}
          {rows.map((r) => (
            <div key={r.id} class="heat-row" role="row">
              <div class="heat-head" role="rowheader">
                <strong>{r.name}</strong>
                <span class="muted small">
                  {r.id}
                  {r.side ? ' · Nebenmission' : ''}
                  {r.expectedLevel ? ` · erwartet Stufe ${r.expectedLevel}` : ''}
                </span>
              </div>
              {axes.difficulties.map((d) => (
                <div key={d} role="gridcell" class="heat-cell">
                  {all ? (
                    <MultiTile cells={playersOrdered.map((p) => pick(r.id, d, p))} players={playersOrdered} reference={reference} route={route} selected={q.cell ?? ''} meta={meta} />
                  ) : (
                    <Tile cell={pick(r.id, d, player)} route={route} selected={selected?.axes.node === r.id && selected.axes.difficulty === d && selected.axes.player === player} />
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
        <p class="muted small footnote">
          Zahl groß: Siegquote. Balken: Siegquote (Punkt) mit 95-%-Intervall (Strich) vor dem Zielbereich (hellgrün, <Term text={GLOSSARY.corridor}>Korridor</Term>). „Niedergestreckt“ = Figuren, die auf 0 Lebenspunkte fielen, je Lauf. Mit {num(exp.spec.runs, 0)} Läufen je Zelle ist das Intervall breit: „unsicher“ heißt, dass es eine Korridor-Grenze schneidet.
        </p>
      </div>
      {selected && <CellDetail exp={exp} cell={selected} meta={meta} onClose={() => navigate(withQuery(route, { cell: '' }))} />}
    </div>
  );
}

