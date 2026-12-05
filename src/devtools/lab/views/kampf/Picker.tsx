/**
 * Choosing a battle: mission, difficulty, player, then one of its runs. Hook-free, so the empty state and the toolbar menu share it.
 * Every change is a route change (the caller navigates), nothing is kept here.
 */
import type { ComponentChildren } from 'preact';
import type { Difficulty } from '../../../../core';
import type { LabMeta } from '../../../../lab/balanceApi';
import type { ExperimentResult } from '../../../../lab/balanceTypes';
import { battleOutcomeText, battleRows, findBattleCell, lostSummary, pickerOptions, type BattleRow, type BattleSelection } from '../../model/kampf';
import { KAMPF } from '../../strings/kampf';
import { DIFFICULTY_LABEL } from '../../strings/shared';
import { ListRow } from '../../ui/ListRow';
import './picker.css';

export interface PickerProps {
  exp: ExperimentResult;
  meta: LabMeta;
  sel: BattleSelection;
  /** the battle shown now, if any */
  seed?: number;
  /** a field changed: the caller completes the selection and navigates */
  onField: (patch: Partial<BattleSelection>) => void;
  onRun: (seed: number) => void;
}

/** Lost battles first (that is why one comes here), each group in run order. */
export const sortedBattles = (rows: readonly BattleRow[]): BattleRow[] => [...rows.filter((r) => r.lost), ...rows.filter((r) => !r.lost)];

function Field({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: ComponentChildren }) {
  return (
    <label class="kfield">
      <span class="kfield-label t-caption t-muted">{label}</span>
      <select class="kselect" value={value} onChange={(e) => onChange((e.currentTarget as HTMLSelectElement).value)}>
        {children}
      </select>
    </label>
  );
}

export function Picker({ exp, meta, sel, seed, onField, onRun }: PickerProps) {
  const opts = pickerOptions(exp, meta, sel);
  const cell = findBattleCell(exp, sel);
  const rows = cell ? sortedBattles(battleRows(cell)) : [];
  const T = KAMPF.toolbar;
  return (
    <div class="kpicker">
      <div class="kpicker-fields">
        <Field label={T.mission} value={sel.mission} onChange={(v) => onField({ mission: v })}>
          {opts.missions.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </Field>
        <Field label={T.difficulty} value={sel.difficulty} onChange={(v) => onField({ difficulty: v as Difficulty })}>
          {opts.difficulties.map((d) => (
            <option key={d} value={d}>
              {DIFFICULTY_LABEL[d]}
            </option>
          ))}
        </Field>
        <Field label={T.player} value={sel.player} onChange={(v) => onField({ player: v })}>
          {opts.players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Field>
      </div>
      <h3 class="kpicker-runs t-caption t-muted">
        {KAMPF.picker.runs}
        {rows.length > 0 && <span> · {lostSummary(rows)}</span>}
      </h3>
      {rows.length === 0 ? (
        <p class="t-muted">{KAMPF.picker.noRuns}</p>
      ) : (
        <ul class="kpicker-list">
          {rows.map((r) => (
            <li key={r.seed}>
              <ListRow
                onClick={() => onRun(r.seed)}
                title={KAMPF.picker.runTitle(r.number)}
                subtitle={battleOutcomeText(r)}
                {...(r.downs > 0 ? { trailing: KAMPF.picker.downs(r.downs) } : {})}
                selected={r.seed === seed}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
