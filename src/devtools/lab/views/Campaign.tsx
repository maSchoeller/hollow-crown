/** "Kampagne": the way through an act per player: army level against the expected level, below win rate, downs and lord down per mission. */
import { useMemo } from 'preact/hooks';
import type { Difficulty } from '../../../core';
import type { LabMeta } from '../../../lab/balanceApi';
import type { ExperimentResult } from '../../../lab/balanceTypes';
import { LineChart, type LineSeries, type MarkerShape } from '../charts/LineChart';
import { corridorWin, downs, num, pct } from '../format';
import { playerLabel, referencePlayer, axesOf } from '../pivot';
import { RunStarter } from '../RunStarter';
import { navigate, withQuery, type Route } from '../router';
import { armyName, GLOSSARY, T } from '../text';
import { Term } from '../Tip';
import { CAMPAIGN_TEXT as X } from './chartViewsText';
import { campaignArmies, campaignNodes, campaignPlayers, outsideSentences, type CampaignPlayer } from './campaignData';
import './curves.css';

const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const MARKS: MarkerShape[] = ['circle', 'square', 'triangle', 'circle', 'square', 'triangle', 'circle', 'square'];
const DASHES = [undefined, '7 4', '2 4', '10 3 2 3', undefined, '7 4', '2 4', '10 3 2 3'];

export function Campaign({ route, exp, meta }: { route: Route; exp: ExperimentResult; meta: LabMeta }) {
  const q = route.query;
  const armies = campaignArmies(exp);
  const nodes = useMemo(() => campaignNodes(exp, meta), [exp, meta]);
  const diffs = (['easy', 'normal', 'hard'] as Difficulty[]).filter((d) => exp.cells.some((c) => c.axes.difficulty === d));
  const difficulty = diffs.find((d) => d === q.diff) ?? (diffs.includes('normal') ? 'normal' : diffs[0] ?? 'normal');
  const army = armies.includes(q.army ?? '') ? q.army! : armies[0] ?? '';
  const ovs = [...new Set(exp.cells.map((c) => c.axes.overrides ?? ''))];
  const ov = ovs.includes(q.ov ?? '') ? (q.ov ?? '') : ovs[0] ?? '';
  const set = (patch: Record<string, string>) => navigate(withQuery(route, patch));

  if (!armies.length || nodes.length < 3)
    return (
      <div class="state state-empty">
        <h2>{X.emptyTitle}</h2>
        <p>{armies.length ? X.fewMissions(nodes.length) : X.noCampaign(exp.spec.id)}</p>
        <RunStarter request={{ preset: 'overview' }}>Übersicht rechnen (alle Missionen, drei Spieler)</RunStarter>
      </div>
    );

  const all = campaignPlayers(exp, meta, difficulty, army, ov);
  const reference = referencePlayer(axesOf(exp), meta);
  const ordered = [...all].sort((a, b) => (a.player === reference ? -1 : b.player === reference ? 1 : 0));
  const wanted = q.pl !== undefined ? q.pl.split(',') : ['novice', 'optimizer'];
  const shown: CampaignPlayer[] = ordered.filter((p) => p.player === reference || wanted.includes(p.player) || (q.pl === undefined && ordered.length <= 4));
  const colorOf = (p: string) => ordered.findIndex((x) => x.player === p) % COLORS.length;
  const toggle = (p: string) => {
    const cur = shown.map((x) => x.player).filter((x) => x !== reference);
    set({ pl: (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]).join(',') || ',' });
  };

  const xOf = (id: string) => nodes.findIndex((n) => n.id === id) + 1;
  const ticks = nodes.map((n, i) => ({ x: i + 1, label: n.id, sub: `Soll ${n.expectedLevel}` }));
  const build = (pick: (s: CampaignPlayer['steps'][number]) => { y: number; lo?: number; hi?: number; text: string }, extra: (s: CampaignPlayer['steps'][number]) => string[]): LineSeries[] =>
    shown.map((p) => {
      const ci = colorOf(p.player);
      return {
        id: p.player,
        label: playerLabel(meta, p.player) + (p.player === reference ? ' (Referenz)' : ''),
        color: COLORS[ci]!,
        marker: MARKS[ci]!,
        ...(DASHES[ci] ? { dash: DASHES[ci] } : {}),
        points: p.steps.map((s) => {
          const v = pick(s);
          return { x: xOf(s.node.id), y: v.y, lo: v.lo ?? v.y, hi: v.hi ?? v.y, text: v.text, detail: [s.node.name, ...extra(s)] };
        }),
      };
    });

  // level chart: the expected level with its tolerance band, the players' levels
  const levelSeries = build((s) => ({ y: s.level, text: `Stufe ${num(s.level)} (erwartet ${s.expected}, ${s.gap >= 0 ? '+' : '−'}${num(Math.abs(s.gap))})` }), (s) => (s.levelOff ? ['außerhalb des erlaubten Bereichs'] : []));
  const expectedSeries: LineSeries = {
    id: 'expected',
    label: 'erwartete Stufe',
    color: '#5a636b',
    marker: 'circle',
    dash: '5 4',
    minor: true,
    points: nodes.map((n) => ({ x: xOf(n.id), y: n.expectedLevel, lo: n.expectedLevel, hi: n.expectedLevel, text: `Stufe ${n.expectedLevel}`, detail: [n.name] })),
  };
  const allLevels = [...levelSeries.flatMap((s) => s.points.map((p) => p.y)), ...nodes.map((n) => n.expectedLevel)];
  const lvMin = Math.max(0, Math.floor(Math.min(...allLevels) - meta.levelTolerance - 0.5));
  const lvMax = Math.ceil(Math.max(...allLevels) + meta.levelTolerance + 0.5);
  const lvTicks = Array.from({ length: lvMax - lvMin + 1 }, (_, i) => lvMin + i);

  const win = build(
    (s) => ({ y: s.cell.stats.winRate, lo: s.cell.stats.winCI[0], hi: s.cell.stats.winCI[1], text: `${pct(s.cell.stats.winRate)} (${pct(s.cell.stats.winCI[0])}–${pct(s.cell.stats.winCI[1])})` }),
    (s) => [`${s.cell.stats.arrived} von ${s.cell.stats.n} Läufen angekommen`, s.phrase],
  );
  const dn = build((s) => ({ y: s.cell.stats.downsAvg, text: downs(s.cell.stats.downsAvg) }), () => []);
  const lord = build((s) => ({ y: s.cell.stats.lordDownSurvivedRate, text: `${pct(s.cell.stats.lordDownSurvivedRate)} der gewonnenen Läufe` }), () => []);
  // the corridor the verdicts were judged against (stored in the cells), not today's content
  const corridor = all[0]?.steps[0]?.cell.verdict.corridor ?? meta.corridors[difficulty];
  const downMax = Math.max(1, Math.ceil(Math.max(...dn.flatMap((s) => s.points.map((p) => p.y)), corridor.downsMax ?? 0) + 0.5));

  const notes = shown.map((p) => ({ p, ...outsideSentences(p, meta.levelTolerance) }));
  const players = ordered.map((p) => p.player);

  return (
    <div class="campaign">
      <div class="toolbar">
        <div class="field">
          Schwierigkeit
          <div class="toolbar-group" role="group" aria-label="Schwierigkeit">
            {diffs.map((d) => (
              <button key={d} type="button" class={`seg${d === difficulty ? ' seg-on' : ''}`} aria-pressed={d === difficulty} onClick={() => set({ diff: d })}>
                {T.difficulty[d]}
              </button>
            ))}
          </div>
        </div>
        {armies.length > 1 && (
          <label class="field">
            Armee
            <select value={army} onChange={(e) => set({ army: (e.target as HTMLSelectElement).value })}>
              {armies.map((a) => (
                <option key={a} value={a}>
                  {armyName(a)}
                </option>
              ))}
            </select>
          </label>
        )}
        {ovs.length > 1 && (
          <label class="field">
            Variante
            <select value={ov} onChange={(e) => set({ ov: (e.target as HTMLSelectElement).value })}>
              {ovs.map((a) => (
                <option key={a} value={a}>
                  {a || 'ohne'}
                </option>
              ))}
            </select>
          </label>
        )}
        <div class="field">
          Spieler im Diagramm
          <div class="chips" role="group" aria-label="Spieler">
            {players.map((p) => (
              <button
                key={p}
                type="button"
                class={`chip${shown.some((s) => s.player === p) ? ' chip-on' : ''}`}
                aria-pressed={shown.some((s) => s.player === p)}
                disabled={p === reference}
                onClick={() => toggle(p)}
                style={{ borderLeftColor: COLORS[colorOf(p)]! }}
              >
                {playerLabel(meta, p)}
                {p === reference ? ' (Referenz)' : ''}
              </button>
            ))}
          </div>
        </div>
        <span class="toolbar-note muted">{X.runsNote(exp.spec.runs, exp.spec.seed)}</span>
      </div>

      <section class="curve-block">
        <h3>
          Armee-Stufe vor jeder Mission
        </h3>
        <p class="muted small">{X.levelLead(meta.levelTolerance)}</p>
        <LineChart
          title="Armee-Stufe vor jeder Mission gegen die erwartete Stufe"
          series={[expectedSeries, ...levelSeries]}
          xTicks={ticks}
          bandLine={{ label: `erlaubt: erwartete Stufe ±${num(meta.levelTolerance)}`, points: nodes.map((n) => ({ x: xOf(n.id), lo: n.expectedLevel - meta.levelTolerance, hi: n.expectedLevel + meta.levelTolerance })) }}
          yMin={lvMin}
          yMax={lvMax}
          yTicks={lvTicks}
          yFormat={(v) => `${v}`}
          height={300}
          noWhiskers
          endLabels={shown.length <= 4}
          xLabel="Mission (Soll = erwartete Stufe)"
          yLabel="Armee-Stufe"
        />
      </section>

      <section class="curve-block">
        <h3>Je Mission, untereinander ausgerichtet</h3>
        <p class="muted small">{X.survivorNote}</p>
        <div class="multiples">
          <div>
            <h4>
              Siegquote <span class="muted">(Korridor {corridorWin(corridor)})</span>
            </h4>
            <LineChart
              title="Siegquote je Mission"
              series={win}
              xTicks={ticks}
              {...(corridor.winMin !== undefined || corridor.winMax !== undefined ? { band: { lo: corridor.winMin ?? 0, hi: corridor.winMax ?? 1, label: 'Korridor' } } : {})}
              height={210}
              legend={false}
              endLabels={false}
              xLabel=""
              yLabel="Siegquote"
            />
          </div>
          <div>
            <h4>
              <Term text={GLOSSARY.downs}>Niedergestreckte</Term> je Lauf
            </h4>
            <LineChart
              title="Niedergestreckte je Lauf je Mission"
              series={dn}
              xTicks={ticks}
              {...(corridor.downsMin !== undefined || corridor.downsMax !== undefined ? { band: { lo: corridor.downsMin ?? 0, hi: corridor.downsMax ?? downMax, label: 'Korridor' } } : {})}
              yMax={downMax}
              yTicks={Array.from({ length: downMax + 1 }, (_, i) => i)}
              yFormat={(v) => num(v, 0)}
              height={210}
              legend={false}
              endLabels={false}
              noWhiskers
              xLabel=""
              yLabel="Figuren je Lauf"
            />
          </div>
          <div>
            <h4>
              <Term text={GLOSSARY.lordDown}>Lord gefallen</Term> <span class="muted">(Grenze {pct(meta.lordDownMax)})</span>
            </h4>
            <LineChart
              title="Anteil gewonnener Läufe, in denen ein Lord fiel, je Mission"
              series={lord}
              xTicks={ticks}
              band={{ lo: 0, hi: meta.lordDownMax, label: `erlaubt bis ${pct(meta.lordDownMax)}` }}
              height={210}
              legend={false}
              endLabels={false}
              noWhiskers
              xLabel=""
              yLabel="Anteil der Siege"
            />
          </div>
        </div>
      </section>

      <section class="curve-block">
        <h3>Missionen außerhalb des Korridors</h3>
        {notes.map(({ p, level, verdict }) => (
          <div key={p.player} class="outside">
            <strong>
              <span class="dot" style={{ background: COLORS[colorOf(p.player)]! }} aria-hidden="true" /> {playerLabel(meta, p.player)}
            </strong>
            {!level.length && !verdict.length ? (
              <span> – alle Missionen im Korridor, Armee-Stufe in der Toleranz.</span>
            ) : (
              <ul>
                {verdict.map((t) => (
                  <li key={t}>Urteil: {t}</li>
                ))}
                {level.map((t) => (
                  <li key={t}>Stufe: {t}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
        <p class="muted small footnote">{X.goldNote}</p>
      </section>
    </div>
  );
}
