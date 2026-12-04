/** "Warum verloren?": the lost runs of one cell in words and small charts; every lost run links into the viewer at its first loss. */
import { useEffect, useState } from 'preact/hooks';
import type { WhyResponse } from '../../../lab/balanceApi';
import type { CellResult, ExperimentResult } from '../../../lab/balanceTypes';
import type { WhyAggregate } from '../../../lab/whyAggregate';
import { Histogram } from '../charts/Histogram';
import { ShareBars } from '../charts/ShareBars';
import { api } from '../data';
import { num, pct } from '../format';
import { href } from '../router';
import { CAUSE, OUT } from '../protocol/text';
import { Term } from '../Tip';
import { GLOSSARY } from '../text';

const cache = new Map<string, WhyResponse>();

/** `reason` is the name of the fallen must-survive unit, or `turns` / `company` as the engine reports them. */
const reasonPhrase = (r: string): string => (r === 'turns' || r === 'timeout' ? 'die Rundengrenze erreicht wurde' : r === 'company' ? 'die ganze Truppe fiel' : `${r} (muss überleben) fiel`);

/** The headline in words, computed from the aggregate. */
export function whySentence(a: WhyAggregate, lost: number, arrived: number): string {
  const who = a.whoFell[0];
  const round = [...a.byRound].sort((x, y) => y.n - x.n)[0];
  const foes = a.byFoeClass.filter((c) => c.key !== '–');
  const foe = foes[0];
  const cause = a.byCause[0];
  const parts = [`${lost} von ${arrived} Läufen gingen verloren (${arrived ? pct(lost / arrived) : '–'}).`];
  // the loss comes from a must-survive unit that fell (the lord): say so first
  const reasons = [...new Set(a.runs.map((r) => r.reason).filter((r) => r && r !== 'defeat'))];
  if (reasons.length) parts.unshift(`Verloren, weil ${reasons.map(reasonPhrase).join(' bzw. ')}.`);
  if (a.losses) {
    if (who) parts.push(`Am häufigsten fällt ${who.key} (${who.n} von ${a.losses} Ausfällen).`);
    if (round) parts.push(`Die meisten Ausfälle kommen in Runde ${round.key}.`);
    if (foe) {
      const top = foes.filter((c) => c.n === foe.n);
      // "meist" only for a clear lead: more than half of the losses, else the tied classes are listed
      if (foe.n * 2 > a.losses) parts.push(`Meist ist ein Gegner der Klasse „${foe.key}“ schuld (${foe.n} von ${a.losses}).`);
      else if (top.length > 1) parts.push(`Gleich oft schuld: ${top.map((c) => `„${c.key}“`).join(' und ')} (je ${foe.n} von ${a.losses}).`);
      else parts.push(`Am häufigsten ist ein Gegner der Klasse „${foe.key}“ schuld (${foe.n} von ${a.losses}).`);
    }
    if (cause && cause.key !== 'strike') parts.push(`Häufigste Ursache: ${CAUSE[cause.key] ?? cause.key}.`);
    parts.push(`Als eine Figur fiel, standen im Schnitt noch ${num(a.foesAtLossAvg, 1)} Gegner.`);
  }
  return parts.join(' ');
}

export function Why({ exp, cell }: { exp: ExperimentResult; cell: CellResult }) {
  const key = `${exp.spec.id}/${cell.key}/${exp.finishedAt}`;
  const [state, setState] = useState<{ status: 'loading' | 'ready' | 'error'; data?: WhyResponse; error?: string }>(() => (cache.has(key) ? { status: 'ready', data: cache.get(key)! } : { status: 'loading' }));
  const load = () => {
    setState({ status: 'loading' });
    api
      .why(exp.spec.id, cell.key)
      .then((data) => {
        cache.set(key, data);
        setState({ status: 'ready', data });
      })
      .catch((e: unknown) => setState({ status: 'error', error: e instanceof Error ? e.message : String(e) }));
  };
  useEffect(() => {
    if (cache.has(key)) setState({ status: 'ready', data: cache.get(key)! });
    else load();
  }, [key]);

  const lostN = cell.runs.filter((r) => r.outcome !== 'victory' && r.outcome !== 'notArrived').length;
  if (state.status === 'loading')
    return (
      <div class="state" aria-busy="true">
        <h2>Verlorene Läufe werden ausgewertet</h2>
        <progress aria-label="Aufzeichnen" />
        <p>
          {lostN} verlorene {lostN === 1 ? 'Lauf wird' : 'Läufe werden'} neu gespielt und aufgezeichnet (höchstens 20). Aufgezeichnete Läufe liegen danach auf der Platte, ein zweiter Aufruf ist schnell.
        </p>
      </div>
    );
  if (state.status === 'error')
    return (
      <div class="state state-error" role="alert">
        <h2>Das hat nicht geklappt</h2>
        <p>{state.error}</p>
        <button type="button" class="btn" onClick={load}>
          Erneut versuchen
        </button>
      </div>
    );
  const a = state.data?.aggregate;
  const arrived = state.data?.arrived ?? cell.stats.arrived;
  const lost = state.data?.lost ?? lostN;
  if (!a)
    return (
      <div class="state state-empty">
        <h2>Keine verlorenen Läufe</h2>
        <p>Alle {arrived} Läufe dieser Zelle wurden gewonnen. Es gibt nichts zu erklären.</p>
      </div>
    );
  const roundDist = Object.fromEntries(a.byRound.map((r) => [r.key, r.n]));
  const mostRound = [...a.byRound].sort((x, y) => y.n - x.n)[0];
  const link = (seed: number, f?: number) => href('protokolle', [exp.spec.id, cell.key, String(seed)], f !== undefined ? { f: String(f + 1) } : {});
  return (
    <div class="why">
      <header class="why-head">
        <h2>Warum verloren? <span class="muted">{cell.label}</span></h2>
        <p class="why-sentence">{whySentence(a, lost, arrived)}</p>
        <p class="muted small">
          Ausgewertet sind {a.recorded} von {lost} verlorenen Läufen{a.recorded < lost ? ' (die ersten 20)' : ''}. Jeder Lauf wurde mit denselben Zufallszahlen neu gespielt und Zug für Zug aufgezeichnet.
        </p>
      </header>
      <div class="why-grid">
        <section class="pcard">
          <h3>Wie die Läufe endeten</h3>
          <ShareBars rows={a.outcomes.map((o) => ({ label: o.key, share: o.n / a.recorded, value: `${o.n} Läufe` }))} />
          <p class="muted small">
            Kampfende in Runde {a.endRound.median} (Median, von {a.endRound.min} bis {a.endRound.max}).
          </p>
        </section>
        <section class="pcard">
          <h3>In welcher Runde fallen Figuren?</h3>
          <Histogram dist={roundDist} p50={mostRound ? Number(mostRound.key) : null} unit="Runden" subject="der Ausfälle" empty="Keine Ausfälle aufgezeichnet." />
          <p class="muted small">
            Anzahl <Term text={GLOSSARY.downs}>Niedergestreckter</Term> je Runde; der dunkle Balken ist die häufigste Runde. Insgesamt {a.losses} Ausfälle, {num(a.lossesPerRun, 1)} je Lauf.
          </p>
        </section>
        <section class="pcard">
          <h3>Wer fällt?</h3>
          <ShareBars rows={a.whoFell.slice(0, 8).map((w) => ({ label: w.key, share: a.losses ? w.n / a.losses : 0, value: `${w.n}×` }))} />
          <p class="muted small">Zuerst fällt: {a.firstToFall.slice(0, 3).map((f) => `${f.key} ${f.n}×`).join(', ') || '–'}.</p>
        </section>
        <section class="pcard">
          <h3>Durch wen und womit?</h3>
          <h4>Klasse des Gegners</h4>
          <ShareBars rows={a.byFoeClass.slice(0, 6).map((w) => ({ label: w.key === '–' ? 'ohne Gegner (Brand, Falle …)' : w.key, share: a.losses ? w.n / a.losses : 0, value: `${w.n}×` }))} />
          <h4>Art des Schadens</h4>
          <ShareBars rows={a.byCause.map((w) => ({ label: CAUSE[w.key] ?? w.key, share: a.losses ? w.n / a.losses : 0, value: `${w.n}×` }))} />
          <p class="muted small">
            Der entscheidende Schlag richtet im Schnitt {num(a.blowAvg, 1)} Schaden an.
            {a.dangerousFoes.length > 0 && ` Gefährlichste Gegner: ${a.dangerousFoes.map((d) => `${d.key} ${d.n}×`).join(', ')}.`}
            {a.finishedOff > 0 && ` ${a.finishedOff} Figuren starben erst, nachdem sie am Boden lagen.`}
          </p>
        </section>
        <section class="pcard">
          <h3>Wie viele Gegner standen noch?</h3>
          <div class="bigpair">
            <div>
              <span class="bigstat-num">{num(a.foesAtLossAvg, 1)}</span>
              <span class="bigstat-label">Gegner standen im Schnitt noch, als eine Figur fiel</span>
            </div>
            <div>
              <span class="bigstat-num">{num(a.foesAtEndAvg, 1)}</span>
              <span class="bigstat-label">Gegner standen noch am Ende des Kampfes</span>
            </div>
          </div>
          <p class="muted small">Viele Gegner am Ende heißt: die Truppe war weit vom Sieg entfernt. Wenige: es war knapp.</p>
        </section>
        <section class="pcard pcard-wide">
          <h3>Schadensanteil der Figuren</h3>
          <table class="table ptable">
            <thead>
              <tr>
                <th>Figur</th>
                <th>Ø Schaden je Lauf</th>
                <th class="num">Abschüsse je Lauf</th>
                <th class="num">Ausgefallen in</th>
                <th class="num">Letzte Runde (Ø)</th>
              </tr>
            </thead>
            <tbody>
              {a.units.map((u) => {
                const weak = u.dealt < a.meanDealt / 2;
                const maxDealt = Math.max(...a.units.map((x) => x.dealt), 1);
                return (
                  <tr key={u.id} class={weak ? 'why-weak' : ''}>
                    <td>
                      {u.name}
                      {weak && (
                        <span class="flag" title="Unter der Hälfte des Durchschnitts der Truppe">
                          ⚑ schwach
                        </span>
                      )}
                    </td>
                    <td>
                      <span class="sharebars-track whybar" aria-hidden="true">
                        <span class="sharebars-fill" style={{ width: `${Math.max(2, (u.dealt / maxDealt) * 100)}%` }} />
                        <span class="whybar-mean" style={{ left: `${(a.meanDealt / maxDealt) * 100}%` }} />
                      </span>{' '}
                      {num(u.dealt, 1)}
                    </td>
                    <td class="num">{num(u.kills, 1)}</td>
                    <td class="num">
                      {u.outRuns} von {u.runs} Läufen
                    </td>
                    <td class="num">{num(u.untilTurn, 1)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p class="muted small">
            Senkrechter Strich = Durchschnitt der Truppe ({num(a.meanDealt, 1)} Schaden). Die Truppe teilt im Schnitt {num(a.damage.player, 0)} Schaden je Lauf aus, die Gegner {num(a.damage.enemy, 0)}.
          </p>
        </section>
        <section class="pcard pcard-wide">
          <h3>Die verlorenen Läufe</h3>
          <table class="table">
            <thead>
              <tr>
                <th>Seed</th>
                <th>Ergebnis</th>
                <th class="num">Runden</th>
                <th>Erster Ausfall</th>
                <th class="num">Ausfälle</th>
                <th class="num">Gegner am Ende</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {a.runs.map((r) => (
                <tr key={r.seed}>
                  <td>{r.seed}</td>
                  <td>
                    {OUT[r.outcome] ?? r.outcome}
                    {r.reason ? ` (${r.reason})` : ''}
                  </td>
                  <td class="num">{r.turns}</td>
                  <td>{r.firstLoss ? `${r.firstLoss.name} in Runde ${r.firstLoss.turn}${r.firstLoss.by ? ` durch ${r.firstLoss.by}` : ''}` : '–'}</td>
                  <td class="num">{r.lossCount}</td>
                  <td class="num">{r.foesAliveAtEnd}</td>
                  <td>
                    <a href={link(r.seed, r.firstLoss?.frame)}>{r.firstLoss ? 'Zum ersten Ausfall →' : 'Protokoll →'}</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
