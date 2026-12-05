/** The before/after matrix: missions down, difficulties across; a cell shows the glyph before, the glyph after and the change in win rate. Arrow keys move, Esc clears. */
import { useRef } from 'preact/hooks';
import type { Difficulty } from '../../../../core';
import type { MatrixLayout, PairRow } from '../../model/versuchResult';
import { ATTRITION_WORD, DIFFICULTY_LABEL, STATE_WORD } from '../../strings/shared';
import { VERSUCH } from '../../strings/versuch';
import { Glyph } from '../../ui/Glyph';
import { Icon } from '../../ui/Icon';
import './matrix.css';

export interface Selected {
  mission: string;
  difficulty: Difficulty;
}

/** The accessible name and tooltip of a cell: both states in words, the rate and the doubt. */
export function cellName(row: PairRow, mission: string): string {
  const word = (r: PairRow['before']): string => `${STATE_WORD[r.state.key]}${r.attrition ? `, ${ATTRITION_WORD}` : ''}`;
  const parts = [`${mission}, ${DIFFICULTY_LABEL[row.difficulty]}`, `${VERSUCH.before}: ${word(row.before)}`, `${VERSUCH.after}: ${word(row.after)}`, VERSUCH.delta(row.points)];
  if (row.moved && !row.clear) parts.push(VERSUCH.uncertain);
  return parts.join('. ');
}

export function ResultMatrix({ layout, missionName, selected, onSelect, onClear }: { layout: MatrixLayout; missionName: (id: string) => string; selected: Selected | undefined; onSelect: (cell: Selected) => void; onClear: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const isSelected = (m: string, d: Difficulty): boolean => selected?.mission === m && selected.difficulty === d;
  // the cell that takes the tab stop: the selected one, else the first that exists
  const first = layout.missions.flatMap((m) => layout.difficulties.map((d) => ({ m, d }))).find((x) => layout.at(x.m, x.d));
  const stop = selected && layout.at(selected.mission, selected.difficulty) ? selected : first ? { mission: first.m, difficulty: first.d } : undefined;

  const move = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClear();
      return;
    }
    const at = (e.target as HTMLElement).closest<HTMLElement>('[data-m]');
    if (!at) return;
    const dr = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    const dc = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dr && !dc) return;
    e.preventDefault();
    let r = layout.missions.indexOf(at.dataset.m ?? '');
    let c = layout.difficulties.indexOf((at.dataset.d ?? '') as Difficulty);
    // step until a cell exists in that direction
    for (;;) {
      r += dr;
      c += dc;
      const m = layout.missions[r];
      const d = layout.difficulties[c];
      if (m === undefined || d === undefined) return;
      if (layout.at(m, d)) {
        onSelect({ mission: m, difficulty: d });
        root.current?.querySelector<HTMLElement>(`[data-m="${m}"][data-d="${d}"]`)?.focus();
        return;
      }
    }
  };

  return (
    <div class="vm" role="group" aria-label={VERSUCH.matrixLabel} ref={root} onKeyDown={move} style={{ gridTemplateColumns: `minmax(128px, 1.1fr) repeat(${layout.difficulties.length}, minmax(136px, 1fr))` }}>
      <span class="vm-corner" aria-hidden="true">
        {VERSUCH.mission}
      </span>
      {layout.difficulties.map((d) => (
        <span class="vm-head" key={d}>
          {DIFFICULTY_LABEL[d]}
        </span>
      ))}
      {layout.missions.map((m) => (
        <MatrixRow key={m} mission={m} name={missionName(m)} layout={layout} stop={stop} isSelected={isSelected} onSelect={onSelect} />
      ))}
    </div>
  );
}

function MatrixRow({ mission, name, layout, stop, isSelected, onSelect }: { mission: string; name: string; layout: MatrixLayout; stop: Selected | undefined; isSelected: (m: string, d: Difficulty) => boolean; onSelect: (cell: Selected) => void }) {
  return (
    <>
      <span class="vm-mission" title={name}>
        {name}
      </span>
      {layout.difficulties.map((d) => {
        const row = layout.at(mission, d);
        if (!row) return <span class="vm-empty" key={d} aria-hidden="true" />;
        const label = cellName(row, name);
        const tone = row.stateChanged && row.after.state.key !== 'keineDaten' ? toneOf(row.after.state.key, row.after.state.lean) : '';
        return (
          <button
            key={d}
            type="button"
            class={`vm-cell${tone ? ` vm-cell-${tone}` : ''}${isSelected(mission, d) ? ' vm-cell-selected' : ''}`}
            data-m={mission}
            data-d={d}
            tabIndex={stop && stop.mission === mission && stop.difficulty === d ? 0 : -1}
            aria-pressed={isSelected(mission, d)}
            aria-label={label}
            title={label}
            onClick={() => onSelect({ mission, difficulty: d })}
          >
            <span class="vm-glyphs">
              <Glyph state={row.before.state.key} {...(row.before.state.lean ? { lean: row.before.state.lean } : {})} attrition={row.before.attrition} label={false} />
              <span class="vm-to">
                <Icon name="chevron" size={16} />
              </span>
              <Glyph state={row.after.state.key} {...(row.after.state.lean ? { lean: row.after.state.lean } : {})} attrition={row.after.attrition} label={false} />
            </span>
            <span class="vm-delta">
              {VERSUCH.delta(row.points)}
              {row.moved && !row.clear && <span class="vm-unsure">{VERSUCH.uncertain}</span>}
            </span>
          </button>
        );
      })}
    </>
  );
}

/** The faint wash behind a cell whose state changed: the colour of the state it changed to. */
function toneOf(state: string, lean: string | undefined): string {
  if (state === 'passt') return 'ok';
  if (state === 'zuLeicht' || (state === 'unsicher' && lean === 'easy')) return 'easy';
  if (state === 'zuSchwer' || (state === 'unsicher' && lean === 'hard')) return 'hard';
  return '';
}
