/** "Stufen-Kurve": win rate over the army level for one mission, one line per difficulty (level-sweep experiments). */
import { useMemo } from 'preact/hooks';
import type { Difficulty } from '../../../core';
import type { ExperimentListEntry, LabMeta } from '../../../lab/balanceApi';
import { LineChart, type LineSeries, type MarkerShape } from '../charts/LineChart';
import { experimentResource, useResource } from '../data';
import { corridorWin, dateTime, downs, pct, pctRange } from '../format';
import { Legend, StatusBadge } from '../Legend';
import { RunStarter } from '../RunStarter';
import { navigate, withQuery, type Route } from '../router';
import { cellStatus } from '../status';
import { GLOSSARY, T } from '../text';
import { Term } from '../Tip';
import { CellDetail } from './CellDetail';
import { LEVEL_TEXT as X } from './chartViewsText';
import { clampNote, levelRowLabel, levelRows, levelRowSub, levelSentence, levelText, sweepSeries, type SweepSeries } from './levelCurveData';
import './overview.css';
import './curves.css';

const DIFF_COLOR: Record<Difficulty, string> = { easy: '#257de0', normal: '#f47230', hard: '#00b894' };
const DIFF_MARK: Record<Difficulty, MarkerShape> = { easy: 'circle', normal: 'square', hard: 'triangle' };
const DIFF_DASH: Record<Difficulty, string | undefined> = { easy: undefined, normal: '7 4', hard: '2 4' };
const VARIANT_DASH = ['10 3 2 3', '14 5', '3 3'];

export function LevelCurve({ route, list, meta }: { route: Route; list: ExperimentListEntry[]; meta: LabMeta }) {
  const q = route.query;
  const missions = meta.nodes.filter((n) => n.kind === 'story');
  const node = missions.find((n) => n.id === q.node)?.id ?? missions.find((n) => list.some((e) => e.id === `level-sweep-${n.id}`))?.id ?? missions[0]?.id ?? '';
  const info = meta.nodes.find((n) => n.id === node);
  const expId = `level-sweep-${node}`;
  const entry = list.find((e) => e.id === expId);
  const res = experimentResource(expId);
  const exp = useResource(entry ? res : undefined);
  const difficulty = (['easy', 'normal', 'hard'] as Difficulty[]).find((d) => d === q.diff) ?? 'normal';
  const set = (patch: Record<string, string>) => navigate(withQuery(route, patch));

  const all = useMemo(() => (exp.data ? sweepSeries(exp.data, node) : []), [exp.data, node]);
  const variants = [...new Set(all.map((s) => s.variant).filter(Boolean))];
  const shownVariants = (q.var ?? '').split(',').filter((v) => variants.includes(v));
  const plain = (d: Difficulty): SweepSeries | undefined => all.find((s) => s.difficulty === d && s.variant === '');
  const picker = (
    <div class="toolbar">
      <label class="field">
        Mission
        <select value={node} onChange={(e) => set({ node: (e.target as HTMLSelectElement).value, cell: '', var: '' })}>
          {missions.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name} ({n.id}, erwartet Stufe {n.expectedLevel}) {list.some((e) => e.id === `level-sweep-${n.id}`) ? '' : '· keine Daten'}
            </option>
          ))}
        </select>
      </label>
      <div class="field">
        Schwierigkeit für Korridor und Satz
        <div class="toolbar-group" role="group" aria-label="Schwierigkeit">
          {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
            <button key={d} type="button" class={`seg${d === difficulty ? ' seg-on' : ''}`} aria-pressed={d === difficulty} onClick={() => set({ diff: d })}>
              {T.difficulty[d]}
            </button>
          ))}
        </div>
      </div>
      <span class="toolbar-note muted">{entry ? `Daten: ${entry.id} · ${entry.runs} Läufe je Punkt · Seeds ab ${exp.data?.spec.seed ?? 1} · gerechnet ${dateTime(entry.finishedAt)}` : ''}</span>
    </div>
  );

  if (!entry)
    return (
      <div>
        {picker}
        <div class="state state-empty">
          <h2>Für {info?.name ?? node} gibt es noch keine Stufen-Kurve</h2>
          <p>{X.emptyText(info?.expectedLevel ?? 0)}</p>
          <RunStarter request={{ preset: 'level-sweep', node, runs: 16 }}>Stufen-Kurve rechnen (16 Läufe, etwa eine Minute)</RunStarter>
        </div>
      </div>
    );
  if (exp.status === 'error' && !exp.data)
    return (
      <div>
        {picker}
        <div class="state state-error" role="alert">
          <h2>Das hat nicht geklappt</h2>
          <p>{exp.error}</p>
          <button type="button" class="btn" onClick={exp.reload}>
            {T.retry}
          </button>
        </div>
      </div>
    );
  if (!exp.data)
    return (
      <div>
        {picker}
        <div class="state" aria-busy="true">
          <p>{T.loading}</p>
        </div>
      </div>
    );
  if (!all.length)
    return (
      <div>
        {picker}
        <div class="state state-empty">
          <h2>Der Lauf „{expId}“ enthält keine künstlichen Armeen</h2>
          <p>Die Stufen-Kurve liest Läufe mit künstlicher Armee (Armee-Art „synthetic“).</p>
        </div>
      </div>
    );

  const data = exp.data;
  const expected = all[0]!.points[0]!.expected;
  const base = plain(difficulty);
  const rows = levelRows(all);
  const anyClamped = rows.some((r) => r.clamped);
  const stale = entry.contentHash !== undefined && (entry.contentHash !== meta.hashes.content || entry.engineHash !== meta.hashes.engine);

  const line = (s: SweepSeries, label: string, color: string, marker: MarkerShape, dash: string | undefined, minor: boolean): LineSeries => ({
    id: `${s.difficulty}|${s.variant}`,
    label,
    color,
    marker,
    ...(dash ? { dash } : {}),
    minor,
    points: s.points
      .filter((p) => p.cell.stats.arrived > 0)
      .map((p) => ({
        x: p.level,
        ...(p.clamped ? { hollow: true } : {}),
        y: p.cell.stats.winRate,
        lo: p.cell.stats.winCI[0],
        hi: p.cell.stats.winCI[1],
        detail: [`${downs(p.cell.stats.downsAvg)} niedergestreckt`, `${p.phrase} · ${p.cell.stats.arrived} Läufe`, ...(clampNote(p.cell) ? [`⚑ ${clampNote(p.cell)}`] : [])],
      })),
  });
  const series: LineSeries[] = [];
  for (const d of ['easy', 'normal', 'hard'] as Difficulty[]) {
    const s = plain(d);
    if (s) series.push(line(s, T.difficulty[d], DIFF_COLOR[d], DIFF_MARK[d], DIFF_DASH[d], false));
  }
  shownVariants.forEach((v, i) => {
    const s = all.find((x) => x.difficulty === difficulty && x.variant === v);
    if (s) series.push(line(s, `${T.difficulty[difficulty]}, ${v}`, DIFF_COLOR[difficulty], DIFF_MARK[difficulty], VARIANT_DASH[i % VARIANT_DASH.length], true));
  });
  // the band is the corridor the verdicts were judged against (stored in the cells), not today's content
  const corridor = (plain(difficulty)?.points[0] ?? all.find((s) => s.difficulty === difficulty)?.points[0])?.cell.verdict.corridor ?? meta.corridors[difficulty];
  const band = corridor.winMin !== undefined || corridor.winMax !== undefined ? { lo: corridor.winMin ?? 0, hi: corridor.winMax ?? 1, label: `Korridor ${T.difficulty[difficulty]}: ${corridorWin(corridor)}` } : undefined;
  const selected = data.cells.find((c) => c.key === q.cell);
  const shownSeries = all.filter((s) => s.variant === '' || (s.difficulty === difficulty && shownVariants.includes(s.variant)));
  const labelOf = (s: SweepSeries) => (s.variant ? `${T.difficulty[s.difficulty]}, ${s.variant}` : T.difficulty[s.difficulty]);

  return (
    <div class={`overview${selected ? ' with-drawer' : ''}`}>
      <div class="overview-main">
        {picker}
        <h2 class="curve-title">
          {info?.name ?? node} <span class="muted">· {node}</span>
        </h2>
        {stale && (
          <p class="curve-stale" role="note">
            ⚠ {T.stale}: {T.staleLong}
          </p>
        )}
        <p class="curve-sentence" aria-live="polite">
          {levelSentence(base, difficulty, expected)}
        </p>
        {variants.length > 0 && (
          <fieldset class="curve-variants">
            <legend>Varianten dazuzeichnen ({T.difficulty[difficulty]})</legend>
            {variants.map((v) => (
              <label key={v} class="check">
                <input
                  type="checkbox"
                  checked={shownVariants.includes(v)}
                  onChange={() => set({ var: (shownVariants.includes(v) ? shownVariants.filter((x) => x !== v) : [...shownVariants, v]).join(',') })}
                />
                {v}
              </label>
            ))}
          </fieldset>
        )}
        <LineChart
          title={`Siegquote über der Armee-Stufe, ${info?.name ?? node}`}
          series={series}
          xTicks={rows.map((r) => ({ x: r.level, label: levelRowLabel(r), sub: levelRowSub(r) }))}
          xMark={{ x: expected, label: `erwartet: Stufe ${levelText(expected)}` }}
          {...(band ? { band } : {})}
          xLabel="Armee-Stufe (künstliche Armee; E = erwartete Stufe der Mission)"
          yLabel="Siegquote (% der Läufe)"
          onPick={(id, x) => {
            const [d, v = ''] = id.split('|');
            const c = all.find((s) => s.difficulty === d && s.variant === v)?.points.find((p) => p.level === x)?.cell;
            if (c) set({ cell: c.key });
          }}
        />
        <p class="muted small footnote">
          Punkt: Siegquote. Strich: 95-%-<Term text={GLOSSARY.wilson}>Intervall</Term>. Grünes Band: <Term text={GLOSSARY.corridor}>Korridor</Term> der gewählten Schwierigkeit. Die Linien einer Stufe sind leicht seitlich versetzt, damit sich die Striche nicht verdecken. Hohler Punkt mit ⚑: die Armee ließ sich nicht auf der gewünschten Stufe bauen und steht auf ihrer tatsächlichen Stufe (gleiche Armeen sind ein Punkt). <Term text={GLOSSARY.eplus}>E+1</Term> heißt: erwartete Stufe plus 1.
        </p>

        <h3 class="curve-tabletitle">Alle Werte</h3>
        <table class="table curve-table">
          <caption class="sr-only">Siegquote, Niedergestreckte und Urteil je Armee-Stufe und Schwierigkeit</caption>
          <thead>
            <tr>
              <th scope="col">Armee-Stufe</th>
              {shownSeries.map((s) => (
                <th key={`${s.difficulty}|${s.variant}`} scope="col">
                  {labelOf(s)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.level} class={r.level === expected && !r.clamped ? 'row-expected' : ''}>
                <th scope="row">
                  {levelRowLabel(r)} <span class="muted">({levelRowSub(r)}{r.level === expected && !r.clamped ? ', erwartet' : ''})</span>
                </th>
                {shownSeries.map((s) => {
                  const p = s.points.find((x) => x.level === r.level);
                  if (!p) return <td key={`${s.difficulty}|${s.variant}`} class="muted">–</td>;
                  const st = p.cell.stats;
                  return (
                    <td key={`${s.difficulty}|${s.variant}`}>
                      <a class="cellink" href={withQuery(route, { cell: p.cell.key })}>
                        <strong>{st.arrived ? pct(st.winRate) : '–'}</strong>
                        <span class="muted small"> {st.arrived ? pctRange(st.winCI[0], st.winCI[1]) : ''}</span>
                        <span class="small"> · {downs(st.downsAvg)}</span>
                        <StatusBadge status={p.status} uncertain={cellStatus(p.cell).uncertain} small />
                        {cellStatus(p.cell).reason && <span class="small muted"> ({cellStatus(p.cell).reason})</span>}
                        {clampNote(p.cell) && (
                          <span class="small clampnote" title={clampNote(p.cell)}>
                            ⚑ {clampNote(p.cell)}
                          </span>
                        )}
                      </a>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <Legend />
        {anyClamped && (
          <p class="curve-stale" role="note">
            ⚑ Mindestens eine Armee ließ sich nicht auf der gewünschten Stufe bauen (eine Figur der Truppe hat schon mehr Stufen, oder die Stufengrenze des Akts greift). Sie steht auf ihrer tatsächlichen Stufe und zählt im Satz oben nicht als Messpunkt.
          </p>
        )}
        <p class="muted small footnote">
          Je Zelle: Siegquote, 95-%-Intervall, <Term text={GLOSSARY.downs}>Niedergestreckte</Term> je Lauf und das Urteil. Ein Klick öffnet die Einzelheiten der Zelle.
        </p>
      </div>
      {selected && <CellDetail exp={data} cell={selected} meta={meta} onClose={() => set({ cell: '' })} />}
    </div>
  );
}
