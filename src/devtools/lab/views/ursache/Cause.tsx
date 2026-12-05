/** The head of the Ursache view (levels one and two): state, one sentence, four metrics, the line on the losses, the lost battles, then the closed rows. */
import type { LabMeta } from '../../../../lab/balanceApi';
import type { ExperimentListEntry } from '../../../../lab/balanceApi';
import type { ExperimentResult } from '../../../../lab/balanceTypes';
import type { CellInfo } from '../../model/cells';
import { missionName, playerName } from '../../model/labels';
import type { RoutePatch } from '../../model/route';
import { battlePatch, battleRows, headMetrics, headSentence, LOST_SHOWN, lossLine, type Selection } from '../../model/ursache';
import { ATTRITION_WORD, DIFFICULTY_LABEL, STATE_WORD } from '../../strings/shared';
import { upperFirst, URSACHE } from '../../strings/ursache';
import { Glyph, glyphLook } from '../../ui/Glyph';
import { ListRow } from '../../ui/ListRow';
import { Metrics } from '../../ui/Metric';
import { Details } from './Details';

export function Cause({ exp, info, sel, meta, experiments, hrefFor }: { exp: ExperimentResult; info: CellInfo; sel: Selection; meta: LabMeta; experiments: ExperimentListEntry[]; hrefFor: (patch: RoutePatch) => string }) {
  const { state, attrition } = info;
  const tone = glyphLook(state.key, state.lean).tone;
  const rows = battleRows(info.cell);
  const shown = rows.slice(0, LOST_SHOWN);
  const rest = rows.slice(LOST_SHOWN);
  const row = (r: (typeof rows)[number]) => <ListRow key={r.key} href={hrefFor(battlePatch(sel, r.seed))} title={r.title} subtitle={r.subtitle} label={`${r.title}. ${r.subtitle}. ${URSACHE.openBattle}`} />;
  return (
    <div class="uc">
      <header class="uc-head">
        <p class="uc-eyebrow">
          <Glyph state={state.key} {...(state.lean ? { lean: state.lean } : {})} {...(attrition ? { attrition } : {})} size={20} label={false} />
          <span class={`uc-state-word uc-tone-${tone}`}>{upperFirst(STATE_WORD[state.key])}</span>
          {attrition && <span class="t-muted">· {ATTRITION_WORD}</span>}
          <span class="t-muted">
            · {missionName(meta, sel.mission)}, {DIFFICULTY_LABEL[sel.difficulty]}, {playerName(meta, sel.player)}
          </span>
        </p>
        <h1 class="uc-sentence t-large">{headSentence(info)}</h1>
      </header>
      <Metrics items={headMetrics(info)} variant="strip" />
      <p class="uc-loss">{lossLine(info.cell)}</p>

      {rows.length > 0 && (
        <section class="uc-section" aria-labelledby="uc-lost-title">
          <h2 id="uc-lost-title" class="t-title">
            {URSACHE.lostBattles}
          </h2>
          <div class="uc-list">
            {shown.map(row)}
            {rest.length > 0 && (
              <details class="uc-more">
                <summary class="uc-more-summary">
                  <span class="uc-when-closed">{URSACHE.showMoreLost(rest.length)}</span>
                  <span class="uc-when-open">{URSACHE.showLessLost}</span>
                </summary>
                {rest.map(row)}
              </details>
            )}
          </div>
        </section>
      )}

      <section class="uc-section" aria-label={URSACHE.detailsLabel}>
        <Details key={info.cell.key} exp={exp} info={info} sel={sel} meta={meta} experiments={experiments} hrefFor={hrefFor} />
      </section>
    </div>
  );
}
