import { Glyph } from '../ui/Glyph';
import { ATTRITION_HELP, GLOSSARY, STATE_HELP, STATE_WORD } from '../strings/shared';
import type { StateKey } from '../model/state';

const ROWS: Array<{ state: StateKey; lean?: 'easy' | 'hard' }> = [{ state: 'passt' }, { state: 'zuLeicht' }, { state: 'zuSchwer' }, { state: 'unsicher', lean: 'easy' }, { state: 'unsicher', lean: 'hard' }, { state: 'kaumErreicht' }, { state: 'keineDaten' }];

/** The glossary in the help popover: what the glyphs mean, what Ausfälle and Tote are. */
export function HelpContent() {
  return (
    <div class="help">
      <h3 class="t-title">{GLOSSARY.states}</h3>
      <ul class="help-list">
        {ROWS.map((r) => (
          <li key={`${r.state}${r.lean ?? ''}`}>
            <Glyph state={r.state} {...(r.lean ? { lean: r.lean } : {})} label={false} />
            <span>
              <b>{r.lean ? `${STATE_WORD[r.state]} (${r.lean === 'easy' ? GLOSSARY.leanEasy : GLOSSARY.leanHard})` : STATE_WORD[r.state]}</b>
              <span class="t-muted"> – {STATE_HELP[r.state]}</span>
            </span>
          </li>
        ))}
        <li>
          <Glyph state="passt" attrition label={false} />
          <span class="t-muted">{ATTRITION_HELP}</span>
        </li>
      </ul>
      <h3 class="t-title help-gap">{GLOSSARY.terms}</h3>
      <dl class="help-terms">
        {[GLOSSARY.wins, GLOSSARY.downs, GLOSSARY.deaths].map(([term, text]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd class="t-muted">{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
