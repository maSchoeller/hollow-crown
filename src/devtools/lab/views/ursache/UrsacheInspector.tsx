/** Inspector of the Ursache view: the same mission on the other difficulties ("Nachbarn") and the same cell for the other player types ("Spielertypen"), as clickable rows. */
import type { LabMeta } from '../../../../lab/balanceApi';
import type { ExperimentResult } from '../../../../lab/balanceTypes';
import { missionName, playerName } from '../../model/labels';
import type { RoutePatch } from '../../model/route';
import { cellPatch, neighbourRows, playerRows, type CompareRow, type Resolved } from '../../model/ursache';
import { DIFFICULTY_LABEL, STATE_WORD } from '../../strings/shared';
import { upperFirst, URSACHE } from '../../strings/ursache';
import { Glyph } from '../../ui/Glyph';
import { ListRow } from '../../ui/ListRow';

export function UrsacheInspector({ exp, r, meta, hrefFor }: { exp: ExperimentResult; r: Resolved; meta: LabMeta; hrefFor: (patch: RoutePatch) => string }) {
  const sel = r.selection;
  const info = r.info;
  if (!sel || !info) return null;
  const neighbours = neighbourRows(r.cells, sel);
  const players = playerRows(exp, r.players, sel, (id) => playerName(meta, id));
  const row = (c: CompareRow, patch: RoutePatch) => (
    <ListRow
      key={c.id}
      href={hrefFor(patch)}
      selected={c.current}
      leading={<Glyph state={c.info.state.key} {...(c.info.state.lean ? { lean: c.info.state.lean } : {})} {...(c.info.attrition ? { attrition: true } : {})} size={20} />}
      title={c.title}
      subtitle={c.subtitle}
      trailing={c.win}
      chevron={false}
    />
  );
  return (
    <div class="uc-insp">
      <h2 class="t-title">{missionName(meta, sel.mission)}</h2>
      <p class="t-caption t-muted">{URSACHE.stateLine(DIFFICULTY_LABEL[sel.difficulty], playerName(meta, sel.player))}</p>
      <p class="uc-insp-state">
        <Glyph state={info.state.key} {...(info.state.lean ? { lean: info.state.lean } : {})} {...(info.attrition ? { attrition: true } : {})} size={20} label={false} />
        <span>{upperFirst(STATE_WORD[info.state.key])}</span>
      </p>
      {neighbours.length > 0 && (
        <section class="uc-insp-sec" aria-labelledby="uc-insp-nb">
          <h3 id="uc-insp-nb" class="uc-insp-h">
            {URSACHE.neighbours}
          </h3>
          <div class="uc-list">{neighbours.map((c) => row(c, cellPatch(sel, { difficulty: c.id as typeof sel.difficulty })))}</div>
        </section>
      )}
      {players.length > 0 && (
        <section class="uc-insp-sec" aria-labelledby="uc-insp-pl">
          <h3 id="uc-insp-pl" class="uc-insp-h">
            {URSACHE.playerTypes}
          </h3>
          <div class="uc-list">{players.map((c) => row(c, cellPatch(sel, { player: c.id })))}</div>
        </section>
      )}
    </div>
  );
}
