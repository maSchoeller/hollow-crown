/** The grid of the Lage view (matrix and campaign share it): rows are missions, columns difficulties, one focusable cell each. */
import type { ComponentChildren } from 'preact';
import type { Difficulty } from '../../../../core';
import { firstCell, gridCell, isMoveKey, moveInGrid, type CellPos, type Grid } from '../../model/lageGrid';
import type { CellInfo } from '../../model/cells';
import { DIFFICULTY_LABEL } from '../../strings/shared';
import { LAGE } from '../../strings/lage';
import './lageGrid.css';

export interface CellView {
  body: ComponentChildren;
  /** the full sentence for assistive tech */
  label: string;
  /** the native tooltip: the word of the glyph */
  title: string;
}

export interface LageGridProps {
  grid: Grid;
  label: string;
  missionLabel: (id: string) => string;
  selected: CellPos | undefined;
  cellView: (info: CellInfo, row: number, col: number) => CellView;
  onSelect: (p: CellPos) => void;
  onOpen: (p: CellPos) => void;
  variant?: 'matrix' | 'campaign';
}

const focusCell = (root: HTMLElement, p: CellPos): void => {
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-mission]'))) if (el.dataset.mission === p.mission && el.dataset.difficulty === p.difficulty) el.focus();
};

export function LageGrid({ grid, label, missionLabel, selected, cellView, onSelect, onOpen, variant = 'matrix' }: LageGridProps) {
  // roving tabindex: the selected cell is the one tab stop, else the first
  const stop = selected && gridCell(grid, selected) ? selected : firstCell(grid);
  const onKeyDown = (e: KeyboardEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-mission]');
    if (!el) return;
    const at: CellPos = { mission: el.dataset.mission ?? '', difficulty: el.dataset.difficulty as Difficulty };
    if (e.key === 'Enter') {
      e.preventDefault();
      onOpen(at);
    } else if (isMoveKey(e.key)) {
      e.preventDefault();
      const to = moveInGrid(grid, at, e.key);
      if (to) {
        onSelect(to);
        focusCell(e.currentTarget as HTMLElement, to);
      }
    }
  };
  return (
    <div class={`lgrid lgrid-${variant}`} role="grid" aria-label={label} style={`--cols:${grid.difficulties.length}`} onKeyDown={onKeyDown}>
      <div class="lgrid-head" role="row">
        <span class="lgrid-colhead" role="columnheader">
          {LAGE.missionColumn}
        </span>
        {grid.difficulties.map((d) => (
          <span key={d} class="lgrid-colhead" role="columnheader">
            {DIFFICULTY_LABEL[d]}
          </span>
        ))}
      </div>
      {grid.rows.map((row, r) => (
        <div key={row.mission} class="lgrid-row" role="row">
          <span class="lgrid-label" role="rowheader">
            {missionLabel(row.mission)}
          </span>
          {row.cells.map((info, c) => {
            const d = grid.difficulties[c]!;
            if (!info) return <span key={d} class="lgrid-gap" role="gridcell" aria-label={LAGE.noRate} />;
            const v = cellView(info, r, c);
            const sel = !!selected && selected.mission === info.mission && selected.difficulty === info.difficulty;
            const tab = !!stop && stop.mission === info.mission && stop.difficulty === info.difficulty;
            return (
              <button key={d} type="button" role="gridcell" class="lgrid-cell" data-state={info.state.key} data-mission={info.mission} data-difficulty={info.difficulty} aria-selected={sel} aria-label={v.label} title={v.title} tabIndex={tab ? 0 : -1} onClick={() => onSelect({ mission: info.mission, difficulty: info.difficulty })}>
                {v.body}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
