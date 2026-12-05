/** The result under the answer sentence: the before/after matrix, the two actions, and level 3 (override lines, every cell by effect) behind disclosures. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ContentView } from '../../../../lab/balanceApi';
import { handEditWithOld } from '../../model/versuchCurrent';
import { num } from '../../format';
import { byEffect, copyText, type MatrixLayout, type Pairing, type VariantChanges } from '../../model/versuchResult';
import { DIFFICULTY_LABEL, STATE_WORD, WORD } from '../../strings/shared';
import { VERSUCH } from '../../strings/versuch';
import { Button, ButtonLink } from '../../ui/Button';
import { Disclosure } from '../../ui/Disclosure';
import { Glyph } from '../../ui/Glyph';
import { ResultMatrix, type Selected } from './ResultMatrix';
import './result.css';

export interface ResultPanelProps {
  pairing: Pairing;
  layout: MatrixLayout;
  missionName: (id: string) => string;
  selected: Selected | undefined;
  onSelect: (cell: Selected) => void;
  onClear: () => void;
  changes: VariantChanges;
  descriptions: readonly string[];
  balance: ContentView['balance'] | undefined;
  /** base and variant were simulated with different content or rules */
  mixedState: boolean;
  /** the variant is stored under a scratch id: it can be kept under a name */
  canSave: boolean;
  onSave: () => void;
  runsHref: string;
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = () => {
    const flash = (ok: boolean) => {
      setDone(ok);
      setFailed(!ok);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        setDone(false);
        setFailed(false);
      }, 1500);
    };
    // no clipboard on a non-secure address, or the permission was denied: say so instead of staying silent
    if (!navigator.clipboard) return flash(false);
    navigator.clipboard.writeText(text).then(() => flash(true), () => flash(false));
  };
  return (
    <Button onClick={copy} disabled={!text} aria-live="polite">
      {failed ? VERSUCH.copyFailed : done ? VERSUCH.copied : VERSUCH.copyChange}
    </Button>
  );
}

export function ResultPanel(p: ResultPanelProps) {
  const rows = byEffect(p.pairing.rows);
  const handLines = p.changes.lines.map((l) => handEditWithOld(l, p.balance));
  const copy = copyText(p.changes, p.descriptions);
  return (
    <section class="vr" aria-label={VERSUCH.matrixLabel}>
      {p.mixedState && (
        <p class="vr-note" role="status">
          {VERSUCH.baseStale} <ButtonLink variant="text" href={p.runsHref}>{VERSUCH.recomputeRun}</ButtonLink>
        </p>
      )}
      <ResultMatrix layout={p.layout} missionName={p.missionName} selected={p.selected} onSelect={p.onSelect} onClear={p.onClear} />
      <div class="vr-actions">
        <CopyButton text={copy} />
        {p.canSave && <Button onClick={p.onSave}>{VERSUCH.saveAsRun}</Button>}
      </div>
      <div class="vr-detail">
        {p.changes.lines.length > 0 && (
          <Disclosure title={VERSUCH.linesTitle} summary={VERSUCH.linesSummary(p.changes.lines.length)}>
            <h3 class="vr-sub">{VERSUCH.linesHand}</h3>
            <pre class="vr-code">{handLines.join('\n')}</pre>
            <p class="t-caption">{VERSUCH.linesNote}</p>
          </Disclosure>
        )}
        <Disclosure title={VERSUCH.cellsTitle} summary={VERSUCH.cellsSummary(rows.length)}>
          <table class="vr-table">
            <thead>
              <tr>
                <th scope="col">{VERSUCH.mission}</th>
                <th scope="col">{VERSUCH.before}</th>
                <th scope="col">{VERSUCH.after}</th>
                <th scope="col" class="vr-num">
                  {VERSUCH.flippedTitle}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.mission}|${r.difficulty}`}>
                  <th scope="row">
                    {p.missionName(r.mission)}
                    <span class="t-caption"> {DIFFICULTY_LABEL[r.difficulty]}</span>
                  </th>
                  <td>
                    <span class="vr-state">
                      <Glyph state={r.before.state.key} {...(r.before.state.lean ? { lean: r.before.state.lean } : {})} attrition={r.before.attrition} size={16} />
                      {Math.round(r.before.cell.stats.winRate * 100)} %
                    </span>
                    <span class="t-caption">{STATE_WORD[r.before.state.key]}</span>
                  </td>
                  <td>
                    <span class="vr-state">
                      <Glyph state={r.after.state.key} {...(r.after.state.lean ? { lean: r.after.state.lean } : {})} attrition={r.after.attrition} size={16} />
                      {Math.round(r.after.cell.stats.winRate * 100)} %
                    </span>
                    <span class="t-caption">
                      {STATE_WORD[r.after.state.key]}, {VERSUCH.delta(r.points)}
                      {r.moved && !r.clear ? `, ${VERSUCH.uncertain}` : ''}
                    </span>
                  </td>
                  <td class="vr-num" title={VERSUCH.flippedText(r.gained, r.lost, r.paired)}>
                    +{r.gained} / −{r.lost}
                    <span class="t-caption">
                      {WORD.downs} {num(r.before.cell.stats.downsAvg, 1)} → {num(r.after.cell.stats.downsAvg, 1)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {(p.pairing.onlyBase > 0 || p.pairing.onlyVariant > 0) && <p class="t-caption">{VERSUCH.cellsOnly(p.pairing.onlyBase, p.pairing.onlyVariant)}</p>}
        </Disclosure>
      </div>
    </section>
  );
}
