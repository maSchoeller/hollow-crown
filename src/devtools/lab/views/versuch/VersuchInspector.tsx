/** Inspector of the Versuch view: the selected cell before and after (state, reason in one sentence, four numbers). */
import { detailMetrics, reasonOf, type PairRow } from '../../model/versuchResult';
import { DIFFICULTY_LABEL, STATE_WORD, WORD } from '../../strings/shared';
import { VERSUCH } from '../../strings/versuch';
import { ButtonLink } from '../../ui/Button';
import { Glyph } from '../../ui/Glyph';
import { InspectorSlot } from '../../shell/slots';
import './inspector.css';

function StateLine({ title, info }: { title: string; info: PairRow['before'] }) {
  return (
    <div class="vi-state">
      <Glyph state={info.state.key} {...(info.state.lean ? { lean: info.state.lean } : {})} attrition={info.attrition} label={false} />
      <span class="vi-state-text">
        <span class="t-caption">{title}</span>
        <span class="vi-word">{STATE_WORD[info.state.key]}</span>
      </span>
    </div>
  );
}

export function VersuchInspector({ row, hasResult, missionName, causeHref }: { row: PairRow | undefined; hasResult: boolean; missionName: (id: string) => string; causeHref: string | undefined }) {
  return (
    <InspectorSlot>
      <div class="vi">
        {!row ? (
          <p class="t-muted">{hasResult ? VERSUCH.inspectorNone : VERSUCH.inspectorNoResult}</p>
        ) : (
          <>
            <header class="vi-head">
              <h2 class="t-title">{missionName(row.mission)}</h2>
              <p class="t-caption">{DIFFICULTY_LABEL[row.difficulty]}</p>
            </header>
            <div class="vi-states">
              <StateLine title={VERSUCH.stateBefore} info={row.before} />
              <StateLine title={VERSUCH.stateAfter} info={row.after} />
            </div>
            <p class="vi-reason">{reasonOf(row)}</p>
            <table class="vi-table">
              <thead>
                <tr>
                  <td />
                  <th scope="col">{VERSUCH.before}</th>
                  <th scope="col">{VERSUCH.after}</th>
                </tr>
              </thead>
              <tbody>
                {detailMetrics(row, { wins: WORD.wins, downs: WORD.downs, deaths: WORD.deaths, rounds: WORD.rounds }).map((m) => (
                  <tr key={m.label}>
                    <th scope="row">{m.label}</th>
                    <td>{m.before}</td>
                    <td>{m.after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {row.paired > 0 && <p class="t-caption">{VERSUCH.flipped(row.gained, row.lost, row.paired)}</p>}
            {causeHref && (
              <ButtonLink block href={causeHref}>
                {VERSUCH.openCause}
              </ButtonLink>
            )}
          </>
        )}
      </div>
    </InspectorSlot>
  );
}
