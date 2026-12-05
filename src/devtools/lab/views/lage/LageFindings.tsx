/** The findings of the Lage view: at most four rows, worst first, each one a link. */
import { findingPatch } from '../../model/lageFindings';
import type { Finding } from '../../model/findings';
import type { RoutePatch } from '../../model/route';
import { findingText, LAGE } from '../../strings/lage';
import { Glyph } from '../../ui/Glyph';
import { ListRow } from '../../ui/ListRow';
import './lageFindings.css';

export function LageFindings({ findings, answer, missionLabel, hrefFor }: { findings: Finding[]; answer: string; missionLabel: (id: string) => string; hrefFor: (p: RoutePatch) => string }) {
  if (!findings.length) {
    // the answer line already says it when everything fits
    return answer === LAGE.quiet ? null : <p class="lage-quiet t-muted">{LAGE.quiet}</p>;
  }
  return (
    <ul class="lage-findings" aria-label={LAGE.findingsLabel}>
      {findings.map((f, i) => {
        const t = findingText(f, missionLabel);
        return (
          <li key={`${f.kind}-${i}`}>
            <ListRow href={hrefFor(findingPatch(f))} leading={<Glyph state={f.glyph.state} {...(f.glyph.lean ? { lean: f.glyph.lean } : {})} {...(f.glyph.attrition ? { attrition: true } : {})} label={false} />} title={t.sentence} trailing={t.value} />
          </li>
        );
      })}
    </ul>
  );
}
