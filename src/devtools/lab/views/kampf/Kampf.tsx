/**
 * Kampf: watch one battle. Hook-free root: it decides between the states (no run, run missing, loading, no battle, picker) and the battle screen.
 * The address holds the battle (`seed`, `mission`, `difficulty`, `player`), the step (`extra.f`, 1-based) and the chosen unit (`extra.unit`);
 * `from` is where Esc leads back to. An old protocol address names the cell in `extra.cell`.
 */
import type { ViewProps } from '../../shell/contract';
import { InspectorSlot } from '../../shell/slots';
import { battleRows, completeSelection, findBattleCell, seedAfterChange, worstCell, type BattleSelection } from '../../model/kampf';
import { KAMPF } from '../../strings/kampf';
import { SHELL, WORD } from '../../strings/shared';
import { requestNewRun } from '../../requestRun';
import { Button, ButtonLink } from '../../ui/Button';
import { EmptyState, LoadingState } from '../../ui/States';
import { BattleScreen } from './BattleScreen';
import { Picker } from './Picker';
import './kampf.css';

export function Kampf(view: ViewProps) {
  const { route, run, experiments, meta, navigate } = view;
  if (!run) {
    if (experiments.length === 0)
      return <EmptyState title={KAMPF.noRun.title} text={KAMPF.noRun.text} action={<Button variant="primary" onClick={() => requestNewRun('overview')}>{WORD.startRun}</Button>} />;
    if (route.run && !experiments.some((e) => e.id === route.run)) return <EmptyState title={SHELL.runNotFound(route.run)} text={SHELL.runNotFoundText} action={<ButtonLink href={view.hrefFor({ view: 'laeufe' })}>{WORD.runs}</ButtonLink>} />;
    return <LoadingState text={KAMPF.loadingRun} />;
  }
  const { exp } = run;
  const named = route.extra.cell ? exp.cells.find((c) => c.key === route.extra.cell) : undefined;
  // nothing named in the address: start at the hardest-hit cell, that is where a battle is worth watching
  const want: Partial<BattleSelection> = named ? { mission: named.axes.node, difficulty: named.axes.difficulty, player: named.axes.player } : route.mission ? { mission: route.mission, difficulty: route.difficulty, player: route.player } : (worstCell(exp, run.reference) ?? {});
  const sel = completeSelection(exp, meta, want, run.reference);
  if (!sel) return <EmptyState title={KAMPF.noBattles.title} text={KAMPF.noBattles.text} action={<ButtonLink href={view.hrefFor({ view: 'laeufe' })}>{WORD.runs}</ButtonLink>} />;
  const cell = named ?? findBattleCell(exp, sel);
  const rows = cell ? battleRows(cell) : [];
  const seed = route.seed;

  /** a field of the picker changed: the other fields follow, the battle becomes the same run of the new cell (or none while choosing) */
  const onField = (patch: Partial<BattleSelection>) => {
    const next = completeSelection(exp, meta, { ...sel, ...patch }, run.reference);
    if (!next) return;
    const nextSeed = seed === undefined ? undefined : seedAfterChange(exp, next, seed);
    navigate({ ...next, ...(nextSeed !== undefined ? { seed: nextSeed } : { clear: ['seed' as const] }), extra: {} });
  };
  const onRun = (s: number) => navigate({ ...sel, seed: s, extra: {} });
  const onChoose = () => navigate({ ...sel, clear: ['seed'], extra: {} });

  if (seed === undefined) {
    // nothing chosen yet: the picker
    return (
      <div class="kampf">
        <InspectorSlot>
          <p class="t-muted">{KAMPF.inspector.pickerHint}</p>
        </InspectorSlot>
        <section class="kempty">
          <h1 class="t-large">{KAMPF.picker.title}</h1>
          <p class="t-muted">{KAMPF.picker.text}</p>
          <Picker exp={exp} meta={meta} sel={sel} onField={onField} onRun={onRun} />
        </section>
      </div>
    );
  }
  if (!cell || !rows.some((r) => r.seed === seed)) {
    return <EmptyState title={KAMPF.noBattle.title} text={KAMPF.noBattleSeed(seed - exp.spec.seed + 1)} action={<Button variant="primary" onClick={onChoose}>{KAMPF.noBattle.action}</Button>} />;
  }
  return <BattleScreen view={view} exp={exp} cell={cell} sel={sel} seed={seed} onField={onField} onRun={onRun} onChoose={onChoose} />;
}
