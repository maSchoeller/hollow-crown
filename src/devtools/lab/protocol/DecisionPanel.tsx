/** Why the player AI chose a command: the reason in words, the score parts as a diverging bar chart, the rejected alternatives. */
import { describeDecision, germanNote, isMistake, unitLabel } from '../../../lab/describe';
import { recordContext } from '../../../lab/recordRead';
import type { BattleRecord, Frame } from '../../../lab/balanceTypes';
import { num } from '../format';
import { Tip } from '../Tip';
import { P, PART_WORDS } from './text';

const signed = (v: number) => `${v >= 0 ? '+' : '−'}${num(Math.abs(v), 1)}`;

/** Small diverging bar chart: parts left (against) or right (for) of a zero line, value text on every bar. */
export function PartsChart({ parts }: { parts: Record<string, number> }) {
  const rows = Object.entries(parts)
    .filter(([, v]) => Math.abs(v) >= 0.05)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  if (!rows.length) return <p class="muted small">–</p>;
  const max = Math.max(...rows.map(([, v]) => Math.abs(v)), 1);
  const W = 300;
  const LAB = 92;
  const mid = LAB + (W - LAB) / 2;
  const half = (W - LAB) / 2 - 34;
  const H = 20;
  return (
    <svg class="pparts" viewBox={`0 0 ${W} ${rows.length * H + 4}`} role="img" aria-label={`Bausteine des Werts: ${rows.map(([k, v]) => `${PART_WORDS[k] ?? k} ${signed(v)}`).join(', ')}`}>
      <line x1={mid} x2={mid} y1="0" y2={rows.length * H + 2} class="pparts-zero" />
      {rows.map(([k, v], i) => {
        const len = Math.max(2, (Math.abs(v) / max) * half);
        const x = v >= 0 ? mid : mid - len;
        return (
          <g key={k} transform={`translate(0 ${i * H + 2})`}>
            <text x={LAB - 6} y="13" text-anchor="end" class="pparts-label">
              {PART_WORDS[k] ?? k}
            </text>
            <rect x={x} y="3" width={len} height="12" rx="2" class={v >= 0 ? 'pparts-pos' : 'pparts-neg'} />
            <text x={v >= 0 ? mid + len + 4 : mid - len - 4} y="13" text-anchor={v >= 0 ? 'start' : 'end'} class="pparts-val">
              {signed(v)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function DecisionPanel({ rec, frame }: { rec: BattleRecord; frame: Frame }) {
  const d = frame.decision;
  if (!d) return <p class="muted">{P.noDecision}</p>;
  const ctx = recordContext(rec);
  const lines = describeDecision(d, ctx);
  const mistake = isMistake(d);
  return (
    <div class="pdecision">
      {lines.length > 0 && (
        <ul class="pdecision-lines">
          {lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
      {mistake && (
        <p class="pmistake" role="note">
          <strong>⚠ Fehlgriff.</strong> {P.mistake}
        </p>
      )}
      {d.note && !mistake && d.kind !== 'attack' && <p class="muted small">Notiz der KI: {germanNote(d.note)}</p>}
      {d.parts && (
        <>
          <h4>
            <Tip text={P.scoreHelp} wide>
              <span class="term">{P.scoreParts}</span>
            </Tip>{' '}
            {d.score !== undefined && <span class="muted small">(Summe {num(d.score, 1)})</span>}
          </h4>
          <PartsChart parts={d.parts} />
        </>
      )}
      {d.kind === 'attack' && (
        <>
          <h4>{mistake ? P.rejectedMistake : P.rejected}</h4>
          {d.rejected?.length ? (
            <ol class="prejected">
              {d.rejected.map((r, i) => {
                const a = r.action;
                const who = 'target' in a ? unitLabel(ctx, a.target) : a.kind;
                return (
                  <li key={i}>
                    {who} von ({r.to[0]},{r.to[1]}): Wert {num(r.score, 1)}
                    {d.score !== undefined && <span class="muted"> ({signed(r.score - d.score)} gegen die Wahl)</span>}
                  </li>
                );
              })}
            </ol>
          ) : (
            <p class="muted small">{P.rejectedNone}</p>
          )}
        </>
      )}
    </div>
  );
}
