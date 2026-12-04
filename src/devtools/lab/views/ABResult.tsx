/** A/B result: the paired diff per cell (sorted by effect), the baseline and variant heatmaps side by side, the lines to copy. */
import { Fragment } from 'preact';
import { useMemo, useState } from 'preact/hooks';
import type { LabMeta } from '../../../lab/balanceApi';
import { overrideToString } from '../../../lab/balanceOverrides';
import { armyLabel } from '../../../lab/balanceSpec';
import type { CellResult, ExperimentResult } from '../../../lab/balanceTypes';
import { PairBar } from '../charts/PairBar';
import { contentResource, experimentResource, useResource } from '../data';
import { num, pct, pctRange } from '../format';
import { StatusBadge } from '../Legend';
import { axesOf, findCell, missionRows, playerLabel, referencePlayer } from '../pivot';
import { href } from '../router';
import { cellStatus } from '../status';
import { armyName, GLOSSARY, T } from '../text';
import { Term } from '../Tip';
import { handEditWithOld } from './abCurrent';
import { pairCells, pairSummary, type PairRow } from './abDiff';
import './ab.css';

const signedPct = (d: number) => `${d >= 0 ? '+' : '−'}${Math.abs(Math.round(d * 100))} %-Pkt.`;
const arrow = (d: number) => (Math.abs(d) < 0.005 ? '＝' : d > 0 ? '▲' : '▼');

/** The override lines the variant has and the baseline has not (over all paired cells), and the army change. */
export function variantChanges(rows: PairRow[]): { lines: string[]; army: string[] } {
  const lines = new Set<string>();
  const army = new Set<string>();
  for (const r of rows) {
    const base = new Set((r.a.spec.overrides ?? []).map(overrideToString));
    for (const o of r.b.spec.overrides ?? []) {
      const s = overrideToString(o);
      if (!base.has(s)) lines.add(s);
    }
    const la = armyLabel(r.a.spec.army, r.a.spec.player.profile);
    const lb = armyLabel(r.b.spec.army, r.b.spec.player.profile);
    if (JSON.stringify(r.a.spec.army) !== JSON.stringify(r.b.spec.army)) army.add(`${armyName(la)} → ${armyName(lb)}`);
  }
  return { lines: [...lines], army: [...army] };
}

function Copy({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      class="btn btn-small"
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      {done ? '✓ Kopiert' : label}
    </button>
  );
}

function MiniTile({ cell, other }: { cell: CellResult | undefined; other?: CellResult | undefined }) {
  if (!cell) return <div class="tile tile-empty">–</div>;
  const st = cellStatus(cell);
  const s = cell.stats;
  const d = other ? s.winRate - other.stats.winRate : undefined;
  return (
    <div class={`tile abtile st-${st.key}`} title={`${st.phrase}; Siegquote ${pct(s.winRate)} bei ${s.arrived} von ${s.n} Läufen angekommen`}>
      <div class="tile-top">
        <span class="tile-win">{s.arrived ? pct(s.winRate) : '–'}</span>
        <StatusBadge status={st.key} uncertain={st.uncertain} small />
      </div>
      <div class="tile-meta">
        <span>{s.arrived ? pctRange(s.winCI[0], s.winCI[1]) : `0 von ${s.n} angekommen`}</span>
        {d !== undefined && (
          <span class={`delta ${d > 0.004 ? 'delta-up' : d < -0.004 ? 'delta-down' : ''}`}>
            {arrow(d)} {signedPct(d)}
          </span>
        )}
      </div>
    </div>
  );
}

function Heat({ a, b, meta }: { a: ExperimentResult; b: ExperimentResult; meta: LabMeta }) {
  const axes = axesOf(a);
  const [player, setPlayer] = useState(referencePlayer(axes, meta));
  const [army, setArmy] = useState(axes.armies[0] ?? '');
  const rows = missionRows(axes, meta);
  const grid = (e: ExperimentResult, other?: ExperimentResult) => (
    <div class="abheat" style={{ gridTemplateColumns: `minmax(110px, 0.8fr) repeat(${axes.difficulties.length}, minmax(96px, 1fr))` }}>
      <span />
      {axes.difficulties.map((d) => (
        <strong key={d} class="abheat-col">
          {T.difficulty[d]}
        </strong>
      ))}
      {rows.map((m) => (
        <Fragment key={m.id}>
          <span class="abheat-row" title={m.id}>
            {m.name}
          </span>
          {axes.difficulties.map((d) => {
            const pick = { node: m.id, difficulty: d, player, army, overrides: '' };
            const ca = findCell(a, pick) ?? a.cells.find((c) => c.axes.node === m.id && c.axes.difficulty === d && c.axes.player === player);
            const cell = e === a ? ca : ca && b.cells.find((c) => c.label === ca.label);
            const o = other && ca ? a.cells.find((c) => c.label === ca.label) : undefined;
            return <MiniTile key={`${m.id}${d}`} cell={cell} {...(e !== a ? { other: o } : {})} />;
          })}
        </Fragment>
      ))}
    </div>
  );
  return (
    <section class="pcard">
      <h3>Ampel: Basis und Variante nebeneinander</h3>
      <div class="abheat-pick">
        <label class="field field-inline">
          Spielertyp
          <select value={player} onChange={(e) => setPlayer((e.target as HTMLSelectElement).value)}>
            {axes.players.map((p) => (
              <option key={p} value={p}>
                {playerLabel(meta, p)}
              </option>
            ))}
          </select>
        </label>
        {axes.armies.length > 1 && (
          <label class="field field-inline">
            Armee
            <select value={army} onChange={(e) => setArmy((e.target as HTMLSelectElement).value)}>
              {axes.armies.map((p) => (
                <option key={p} value={p}>
                  {armyName(p)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div class="abheat-pair">
        <div>
          <h4>Basis: {a.spec.id}</h4>
          {grid(a)}
        </div>
        <div>
          <h4>Variante: {b.spec.id}</h4>
          {grid(b, a)}
        </div>
      </div>
    </section>
  );
}

export function ABResult({ variantId, baseId, meta }: { variantId: string; baseId: string; meta: LabMeta }) {
  const va = useResource(experimentResource(variantId));
  const ba = useResource(experimentResource(baseId));
  const content = useResource(contentResource);
  const pairing = useMemo(() => (va.data && ba.data ? pairCells(ba.data, va.data) : undefined), [va.data, ba.data]);
  if ((va.status === 'error' && !va.data) || (ba.status === 'error' && !ba.data))
    return (
      <div class="state state-error" role="alert">
        <h2>Das hat nicht geklappt</h2>
        <p>{va.error ?? ba.error}</p>
        <a class="btn" href={href('stellschrauben')}>
          Zurück
        </a>
      </div>
    );
  if (!va.data || !ba.data || !pairing)
    return (
      <div class="state" aria-busy="true">
        <p>{T.loading}</p>
      </div>
    );
  const a = ba.data;
  const b = va.data;
  const ch = variantChanges(pairing.rows);
  const sameContent = a.contentHash === b.contentHash && a.engineHash === b.engineHash;
  const setLines = ch.lines.map((l) => `--set "${l}"`).join('\n');
  return (
    <div class="ab">
      <header class="ab-head">
        <div>
          <h2>
            Variante „{b.spec.id}“ gegen „{a.spec.id}“
          </h2>
          <p class="muted">
            {a.spec.runs === b.spec.runs && a.spec.seed === b.spec.seed ? `Beide Läufe nutzen dieselben ${b.spec.runs} Seeds (ab ${b.spec.seed}) in jeder Zelle: Unterschiede kommen von der Änderung, nicht vom Würfelglück.` : 'Achtung: Basis und Variante haben nicht dieselben Läufe oder Seeds, der Vergleich ist weniger scharf.'}
          </p>
        </div>
        <a class="btn" href={href('stellschrauben')}>
          Neue Variante bauen
        </a>
      </header>
      {!sameContent && (
        <div class="banner banner-warn" role="status">
          <span>
            <strong>⚠ Verschiedener Stand.</strong> Basis und Variante wurden mit anderem Inhalt oder anderen Spielregeln gerechnet; ein Teil der Unterschiede kommt nicht von der Variante. Beide neu rechnen.
          </span>
        </div>
      )}
      <p class="why-sentence">{pairSummary(pairing)}</p>
      {(pairing.onlyA.length > 0 || pairing.onlyB.length > 0) && (
        <p class="muted small">
          Nicht zugeordnet: {pairing.onlyA.length} Zellen nur in der Basis, {pairing.onlyB.length} nur in der Variante.
        </p>
      )}

      <section class="pcard">
        <h3>Was sich geändert hat</h3>
        {ch.lines.length === 0 && ch.army.length === 0 && <p class="muted">Die Variante hat keine Änderung gegenüber der Basis.</p>}
        {ch.army.length > 0 && (
          <p>
            <strong>Armee:</strong> {ch.army.join('; ')}
          </p>
        )}
        {ch.lines.length > 0 && (
          <div class="copybox">
            <div class="copybox-col">
              <div class="copybox-head">
                <strong>Überschreibungen (--set)</strong>
                <Copy text={setLines} label="Kopieren" />
              </div>
              <pre class="code">{ch.lines.map((l) => `--set "${l}"`).join('\n')}</pre>
            </div>
            <div class="copybox-col">
              <div class="copybox-head">
                <strong>Von Hand in die Dateien eintragen</strong>
                <Copy text={ch.lines.map((l) => handEditWithOld(l, content.data?.balance)).join('\n')} label="Kopieren" />
              </div>
              <pre class="code">{ch.lines.map((l) => handEditWithOld(l, content.data?.balance)).join('\n')}</pre>
            </div>
          </div>
        )}
        <p class="muted small">Das Labor schreibt nie in die Inhaltsdateien. Wenn die Variante gefällt, übernimm die Werte von Hand und lass die Basis neu rechnen.</p>
      </section>

      <Heat a={a} b={b} meta={meta} />

      <section class="pcard">
        <h3>Zellen nach Wirkung</h3>
        <table class="table abtable">
          <thead>
            <tr>
              <th>Zelle</th>
              <th>
                <Term text={GLOSSARY.wilson}>Siegquote</Term>: ○ Basis → ■ Variante
              </th>
              <th class="num">Änderung</th>
              <th class="num">
                <Term text="Läufe, die mit demselben Seed anders ausgingen: gewonnen = nur in der Variante gewonnen, verloren = nur in der Basis gewonnen.">Gedrehte Läufe</Term>
              </th>
              <th class="num">
                <Term text={GLOSSARY.downs}>Niedergestreckte</Term> je Lauf
              </th>
              <th>Urteil</th>
            </tr>
          </thead>
          <tbody>
            {pairing.rows.map((r) => {
              const d = r.diff;
              return (
                <tr key={d.label} class={r.clear ? 'ab-clear' : ''}>
                  <td>
                    <strong>{r.b.axes.node}</strong> <span class="muted">{T.difficulty[r.b.axes.difficulty]} · {playerLabel(meta, r.b.axes.player)} · {armyName(r.a.axes.army)}</span>
                  </td>
                  <td class="abcol-bar">
                    <PairBar a={{ rate: d.winA, ci: r.a.stats.winCI }} b={{ rate: d.winB, ci: r.b.stats.winCI }} {...(r.b.verdict.corridor.winMin !== undefined ? { winMin: r.b.verdict.corridor.winMin } : {})} {...(r.b.verdict.corridor.winMax !== undefined ? { winMax: r.b.verdict.corridor.winMax } : {})} />
                    <span class="small">
                      {pct(d.winA)} → {pct(d.winB)}
                    </span>
                  </td>
                  <td class="num">
                    <strong class={d.winDelta > 0.004 ? 'delta-up' : d.winDelta < -0.004 ? 'delta-down' : ''}>
                      {arrow(d.winDelta)} {signedPct(d.winDelta)}
                    </strong>
                    <br />
                    <span class="muted small">{r.clear ? 'eindeutig' : 'im Rauschen möglich'}</span>
                  </td>
                  <td class="num">
                    {d.gained ? `+${d.gained} gewonnen` : '0 gewonnen'}
                    <br />
                    {d.lost ? `−${d.lost} verloren` : '0 verloren'}
                    <span class="muted small"> (von {d.paired})</span>
                  </td>
                  <td class="num">
                    {num(d.downsA)} → {num(d.downsB)}
                  </td>
                  <td>
                    <StatusBadge status={r.statusA} uncertain={r.uncertainA} small /> → <StatusBadge status={r.statusB} uncertain={r.uncertainB} small />
                    {r.verdictChanged && <span class="flag"> ⚑ Urteil geändert</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p class="muted small">Sortiert nach der Größe der Änderung. Zeilen mit Rahmen links: die Intervalle von Basis und Variante überlappen nicht.</p>
      </section>
    </div>
  );
}
