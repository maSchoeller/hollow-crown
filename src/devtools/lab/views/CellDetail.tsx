/** Drawer with everything about one cell (mission x difficulty x player x army); shared by all views that show cells. */
import { useEffect, useRef } from 'preact/hooks';
import type { LabMeta } from '../../../lab/balanceApi';
import type { CellResult, ExperimentResult } from '../../../lab/balanceTypes';
import { Histogram } from '../charts/Histogram';
import { IntervalBar } from '../charts/IntervalBar';
import { ShareBars } from '../charts/ShareBars';
import { corridorDowns, corridorWin, num, pct, pctRange } from '../format';
import { playerLabel } from '../pivot';
import { href } from '../router';
import { cellStatus } from '../status';
import { StatusBadge } from '../Legend';
import { armyName, defeatReasonText, FLAG_TEXT, GLOSSARY, OUTCOME_WORDS, sideName, T } from '../text';
import { Term } from '../Tip';

export function CellDetail({ exp, cell, meta, onClose }: { exp: ExperimentResult; cell: CellResult; meta: LabMeta | undefined; onClose: () => void }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [cell.key]);
  const st = cellStatus(cell);
  const s = cell.stats;
  const v = cell.verdict;
  const node = meta?.nodes.find((n) => n.id === cell.axes.node);
  const expId = exp.spec.id;
  const lost = s.arrived - Math.round(s.winRate * s.arrived);
  const flags = v.flags.filter((f) => FLAG_TEXT[f]);
  const enemyTotal = cell.enemy.count + cell.enemy.reinforcements.count;
  return (
    <aside class="drawer" ref={ref} tabIndex={-1} role="dialog" aria-label={`Details ${node?.name ?? cell.axes.node}`}>
      <header class="drawer-head">
        <div>
          <h2>{node?.name ?? cell.axes.node}</h2>
          <p class="muted">
            {cell.axes.node}
            {node?.kind === 'side' ? ' · Nebenmission' : ''} · {T.difficulty[cell.axes.difficulty]} · {playerLabel(meta, cell.axes.player)} · {armyName(cell.axes.army)}
            {cell.axes.overrides ? ` · ${cell.axes.overrides}` : ''}
          </p>
        </div>
        <button type="button" class="btn btn-ghost" onClick={onClose} aria-label="Details schließen">
          {T.close} ✕
        </button>
      </header>

      <section class="drawer-sec">
        <div class="verdict">
          <StatusBadge status={st.key} uncertain={st.uncertain} />
          <span class="muted">
            {st.reason ? `Entschieden durch: ${st.reason}. ` : ''}
            {st.help}
            {st.uncertain && (st.key === 'tooHard' || st.key === 'tooEasy') ? ' Das Intervall der Siegquote schneidet eine Korridor-Grenze: das Urteil ist unsicher.' : ''}
          </span>
        </div>
        <div class="bigstat">
          <span class="bigstat-num">{s.arrived ? pct(s.winRate) : '–'}</span>
          <span class="bigstat-label">
            Siegquote <span class="muted">({Math.round(s.winRate * s.arrived)} von {s.arrived} angekommenen Läufen)</span>
          </span>
        </div>
        {s.arrived > 0 && <IntervalBar rate={s.winRate} ci={s.winCI} {...(v.corridor.winMin !== undefined ? { winMin: v.corridor.winMin } : {})} {...(v.corridor.winMax !== undefined ? { winMax: v.corridor.winMax } : {})} />}
        <p class="muted small">
          <Term text={GLOSSARY.wilson}>Intervall</Term> {s.arrived ? `${pctRange(s.winCI[0], s.winCI[1])} (${num((s.winRate - s.winCI[0]) * 100, 0).replace(/^/, '−')} / +${num((s.winCI[1] - s.winRate) * 100, 0)} Pkt.)` : '–'} · Hellgrün = <Term text={GLOSSARY.corridor}>Korridor</Term> {corridorWin(v.corridor)}
        </p>
        <dl class="facts">
          <dt>
            <Term text={GLOSSARY.downs}>Niedergestreckte</Term>
          </dt>
          <dd>
            {num(s.downsAvg)} je Lauf <span class="muted">(Korridor {v.corridor.downsChecked ? corridorDowns(v.corridor) : 'wird hier nicht geprüft'})</span>
          </dd>
          {s.deathsAvg !== undefined && (
            <>
              <dt>Gefallene</dt>
              <dd>{num(s.deathsAvg)} je Lauf <span class="muted">(endgültige Verluste)</span></dd>
            </>
          )}
          <dt>
            <Term text={GLOSSARY.lordDown}>Lord-Fall</Term>
          </dt>
          <dd>
            {pct(s.lordDownSurvivedRate)} der Siege <span class="muted">(Grenze {pct(meta?.lordDownMax ?? 0.25)})</span>
          </dd>
          <dt>
            <Term text={GLOSSARY.lastStand}>Letztes Aufbäumen</Term>
          </dt>
          <dd>{pct(s.lastStandRate ?? 0)} der Läufe <span class="muted">(Fürst auf 1 TP gehalten, in „Lord-Fall“ nicht gezählt)</span></dd>
          <dt>Runden der Siege</dt>
          <dd>{s.turns.p50 !== null ? `Median ${s.turns.p50} (p10 ${s.turns.p10}, p90 ${s.turns.p90}) Runden` : '–'}</dd>
          <dt>
            <Term text={GLOSSARY.arrived}>Angekommen</Term>
          </dt>
          <dd>
            {s.arrived} von {s.n} Läufen ({pct(s.arrivalRate)})
          </dd>
          <dt>Zeitgrenze</dt>
          <dd>{pct(s.timeoutRate)} der Läufe</dd>
        </dl>
      </section>

      <section class="drawer-sec">
        <h3>Urteil in Worten</h3>
        {flags.length ? (
          <ul class="flaglist">
            {flags.map((f) => (
              <li key={f}>
                <span title={f}>{FLAG_TEXT[f]}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p class="muted">Keine Auffälligkeiten.</p>
        )}
      </section>

      <section class="drawer-sec">
        <h3>Runden der gewonnenen Läufe</h3>
        <Histogram dist={s.turns.dist} p50={s.turns.p50} />
      </section>

      <section class="drawer-sec">
        <h3>Warum nicht gewonnen? ({lost} Läufe)</h3>
        <ShareBars rows={Object.entries(s.defeatReasons).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ label: defeatReasonText(k), share: s.arrived ? n / s.arrived : 0, value: `${n} Läufe`, title: k }))} />
      </section>

      <section class="drawer-sec">
        <h3>Nebenziele</h3>
        <ShareBars rows={Object.entries(s.side).map(([k, r]) => ({ label: sideName(k), share: r, value: pct(r), title: k }))} />
        <p class="muted small">Anteil der angekommenen Läufe, die das Nebenziel erfüllt haben.</p>
        {s.sideTried && (
          <ul class="muted small">
            {Object.keys(s.side).map((k) => (
              <li key={k} title={k}>
                {sideName(k)}: versucht {pct(s.sideTried![k] ?? 0)}, davon früh aufgegeben oder verloren {pct(s.sideGaveUp?.[k] ?? 0)} (Anteil aller Läufe)
              </li>
            ))}
          </ul>
        )}
      </section>

      <section class="drawer-sec">
        <h3>Armee gegen Gegner</h3>
        <table class="table">
          <thead>
            <tr>
              <th></th>
              <th>Armee</th>
              <th>Gegner</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>Figuren</th>
              <td>{num(cell.army.deployedAvg)} eingesetzt</td>
              <td>
                {cell.enemy.count}
                {cell.enemy.reinforcements.count ? ` + ${cell.enemy.reinforcements.count} Verstärkung` : ''}
              </td>
            </tr>
            <tr>
              <th>
                <Term text={GLOSSARY.armyLevel}>Ø Stufe</Term>
              </th>
              <td>
                {num(cell.army.levelAvg)} <span class="muted">(erwartet {cell.army.expectedLevel})</span>
              </td>
              <td>{num(cell.enemy.levelAvg)}</td>
            </tr>
            <tr>
              <th>
                <Term text={GLOSSARY.power}>Stärke</Term>
              </th>
              <td>{Math.round(cell.army.powerAvg)}</td>
              <td>
                {cell.enemy.power}
                {cell.enemy.reinforcements.count ? ` (+${cell.enemy.reinforcements.power})` : ''}
              </td>
            </tr>
          </tbody>
        </table>
        {enemyTotal > 0 && cell.enemy.note && <p class="muted small">Gegnerzahlen gegen eine frische Truppe gerechnet; Leutnants wachsen mit der Armee, die echte Stufe steht links.</p>}
      </section>

      <section class="drawer-sec">
        <h3>
          Läufe <span class="muted">({cell.runs.length}, Seeds {cell.runs[0]?.seed}–{cell.runs.at(-1)?.seed})</span>
        </h3>
        <div class="runlist">
          <table class="table">
            <thead>
              <tr>
                <th>Seed</th>
                <th>Ergebnis</th>
                <th>Runden</th>
                <th>Niederg.</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {cell.runs.map((r) => (
                <tr key={r.seed} class={r.outcome === 'victory' ? '' : 'run-lost'}>
                  <td>{r.seed}</td>
                  <td>{OUTCOME_WORDS[r.outcome]}</td>
                  <td>{r.outcome === 'notArrived' ? '–' : r.turns}</td>
                  <td>{r.outcome === 'notArrived' ? '–' : r.downs}</td>
                  <td>{r.outcome !== 'notArrived' && <a href={href('protokolle', [expId, cell.key, String(r.seed)])}>Protokoll →</a>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <footer class="drawer-foot">
        <a class="btn" href={href('stufen-kurve', [], { node: cell.axes.node, diff: cell.axes.difficulty })}>
          Stufen-Kurve für diese Mission
        </a>
        <a class="btn" href={href('protokolle', [expId, cell.key], { why: '1' })}>
          Warum verloren?
        </a>
      </footer>
    </aside>
  );
}
