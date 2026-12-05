/** Inspector of the Lage view: the selected cell in four short parts: state and reason, four numbers, the players, the neighbours. */
import type { LabMeta } from '../../../../lab/balanceApi';
import { num, pct } from '../../format';
import type { CellInfo } from '../../model/cells';
import { cellMetrics, reasonSentence } from '../../model/lageReason';
import { neighboursOf, type CellPos, type Grid } from '../../model/lageGrid';
import { missionName, playerName } from '../../model/labels';
import type { RoutePatch } from '../../model/route';
import { LAGE } from '../../strings/lage';
import { ATTRITION_WORD, DIFFICULTY_LABEL, STATE_WORD, WORD } from '../../strings/shared';
import { Button, ButtonLink } from '../../ui/Button';
import { Glyph, glyphLook } from '../../ui/Glyph';
import { ListRow } from '../../ui/ListRow';
import { Metrics } from '../../ui/Metric';
import './lageInspector.css';

export interface LageInspectorProps {
  meta: LabMeta;
  selected: CellInfo | undefined;
  /** the route names a cell this run does not have */
  missing: boolean;
  grid: Grid;
  player: string;
  /** the same cell for every player */
  byPlayer: Array<{ player: string; info: CellInfo | undefined }>;
  hrefFor: (p: RoutePatch) => string;
  onClear: () => void;
}

const glyphOf = (c: CellInfo, size: number) => <Glyph state={c.state.key} {...(c.state.lean ? { lean: c.state.lean } : {})} {...(c.attrition ? { attrition: true } : {})} size={size} label={false} />;
const downsLine = (c: CellInfo): string => `${num(c.cell.stats.downsAvg)} ${WORD.downs} ${LAGE.perBattle}`;
const rate = (c: CellInfo): string => (c.cell.stats.arrived > 0 ? pct(c.cell.stats.winRate) : LAGE.noRate);

export function LageInspector({ meta, selected, missing, grid, player, byPlayer, hrefFor, onClear }: LageInspectorProps) {
  if (missing)
    return (
      <div class="insp" aria-label={LAGE.ariaInspector}>
        <p class="t-muted">{LAGE.missingCellTitle}</p>
        <div class="insp-action">
          <Button variant="secondary" block onClick={onClear}>
            {LAGE.clearSelection}
          </Button>
        </div>
      </div>
    );
  if (!selected)
    return (
      <div class="insp" aria-label={LAGE.ariaInspector}>
        <p class="t-muted">{LAGE.noSelection}</p>
        <p class="t-caption t-muted insp-hint">{LAGE.noSelectionHint}</p>
      </div>
    );

  const at: CellPos = { mission: selected.mission, difficulty: selected.difficulty };
  const tone = glyphLook(selected.state.key, selected.state.lean).tone;
  const neighbours = neighboursOf(grid, at);
  const players = byPlayer.filter((p) => p.info);
  return (
    <div class="insp" aria-label={LAGE.ariaInspector}>
      <h2 class="t-title">{`${missionName(meta, selected.mission)}, ${DIFFICULTY_LABEL[selected.difficulty]}`}</h2>
      <p class={`insp-state insp-tone-${tone}`}>
        {glyphOf(selected, 20)}
        <b>{STATE_WORD[selected.state.key]}</b>
        {selected.attrition && <span class="t-muted">{`, ${ATTRITION_WORD}`}</span>}
      </p>
      <p class="insp-reason t-muted">{reasonSentence(selected)}</p>
      <Metrics items={cellMetrics(selected)} variant="grid" />
      <div class="insp-action">
        <ButtonLink variant="secondary" block href={hrefFor({ view: 'ursache', ...at })}>
          {LAGE.openCause}
        </ButtonLink>
      </div>
      {players.length > 1 && (
        <section class="insp-list">
          <h3 class="insp-h">{LAGE.playerTypes}</h3>
          {players.map(({ player: p, info }) => (
            <ListRow key={p} href={hrefFor({ player: p })} leading={glyphOf(info!, 20)} title={playerName(meta, p)} subtitle={downsLine(info!)} trailing={rate(info!)} selected={p === player} />
          ))}
        </section>
      )}
      {neighbours.length > 0 && (
        <section class="insp-list">
          <h3 class="insp-h">{LAGE.neighbours}</h3>
          {neighbours.map((n) => (
            <ListRow key={n.difficulty} href={hrefFor({ difficulty: n.difficulty })} leading={glyphOf(n, 20)} title={DIFFICULTY_LABEL[n.difficulty]} subtitle={downsLine(n)} trailing={rate(n)} />
          ))}
        </section>
      )}
    </div>
  );
}
