/**
 * The sheet "Lauf starten": presets first (one choice, with a line on what it measures); the own scope sits behind a disclosure and,
 * once opened, replaces the preset. One primary button, the size of the run in one line.
 */
import { useState } from 'preact/hooks';
import type { LabMeta } from '../../../../lab/balanceApi';
import { api, pollSoon } from '../../data';
import { battleCount, cellCount, customRequest, defaultMission, defaultScope, initialPreset, orderedPresets, presetRequest, presetSize, presetText, presetTitle, scopeProblem, scopeProblemText, type CustomScope } from '../../model/laeufeSheet';
import type { ViewProps } from '../../shell/contract';
import { LAEUFE, SHEET } from '../../strings/laeufe';
import { Button } from '../../ui/Button';
import { Disclosure } from '../../ui/Disclosure';
import { Sheet } from '../../ui/Sheet';
import { CustomScopeFields } from './CustomScope';
import './runSheet.css';

export interface RunSheetProps {
  meta: LabMeta;
  /** a preset id the sheet opens on (from `requestNewRun(preset)`) */
  preset?: string;
  /** called when the sheet closes; `jobId` is set when a run was started */
  onClose: (jobId?: string) => void;
  /** the view props of the shell (not needed here: the sheet reads everything from `meta`) */
  view: ViewProps;
}

export function RunSheet({ meta, preset, onClose }: RunSheetProps) {
  const presets = orderedPresets(meta.presets);
  const [presetId, setPresetId] = useState(() => initialPreset(meta.presets, preset));
  const [node, setNode] = useState(() => defaultMission(meta));
  const [custom, setCustom] = useState(false);
  /** bumped when a preset is chosen: the disclosure closes with it */
  const [discKey, setDiscKey] = useState(0);
  const [scope, setScope] = useState<CustomScope>(() => defaultScope(meta));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const chosen = meta.presets.find((p) => p.id === presetId);
  const problem = custom ? scopeProblem(scope, meta) : undefined;
  const size = custom ? { cells: cellCount(scope), runs: scope.runs, battles: battleCount(cellCount(scope), scope.runs) } : chosen ? presetSize(chosen) : undefined;
  const tooBig = !!size && size.battles > meta.limits.maxBattles;
  const blocked = custom ? !!problem : !chosen || tooBig;
  const problemText = custom ? (problem ? scopeProblemText(problem, meta) : '') : tooBig ? SHEET.tooBig(meta.limits.maxBattles) : '';

  const choosePreset = (id: string) => {
    setPresetId(id);
    if (custom) {
      setCustom(false);
      setDiscKey((k) => k + 1);
    }
  };

  const submit = async (e: Event) => {
    e.preventDefault();
    if (blocked || busy) return;
    setError('');
    setBusy(true);
    try {
      const req = custom || !chosen ? customRequest(scope, new Date()) : presetRequest(chosen, node);
      const job = await api.run(req);
      pollSoon();
      onClose(job.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate>
      <Sheet
        title={SHEET.title}
        width={560}
        onClose={() => onClose()}
        footer={
          <>
            <Button onClick={() => onClose()}>{SHEET.cancel}</Button>
            <Button variant="primary" type="submit" disabled={blocked || busy}>
              {busy ? SHEET.starting : SHEET.start}
            </Button>
          </>
        }
      >
        <fieldset class="rs-group rs-presets">
          <legend class="rs-legend">{SHEET.presetsHint}</legend>
          {presets.map((p) => {
            const on = !custom && p.id === presetId;
            return (
              <label key={p.id} class={`rs-choice${on ? ' rs-choice-on' : ''}`}>
                <input type="radio" name="preset" value={p.id} checked={on} onChange={() => choosePreset(p.id)} />
                <span class="rs-choice-main">
                  <span class="rs-choice-title">{presetTitle(p)}</span>
                  <span class="rs-choice-text">{presetText(p)}</span>
                </span>
                <span class="rs-choice-meta">{LAEUFE.cellsAndRuns(p.cells, p.runs)}</span>
              </label>
            );
          })}
        </fieldset>

        {!custom && chosen?.needsNode && (
          <label class="rs-group rs-field">
            <span class="rs-legend">{SHEET.missionFor}</span>
            <select class="rs-input" value={node} onChange={(e) => setNode((e.target as HTMLSelectElement).value)}>
              {meta.nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.name}
                </option>
              ))}
            </select>
          </label>
        )}

        <Disclosure key={discKey} title={LAEUFE.customScope} onToggle={setCustom}>
          <CustomScopeFields meta={meta} scope={scope} onChange={setScope} />
        </Disclosure>

        <div class="rs-size" aria-live="polite">
          {size && <p class="t-muted">{SHEET.size(size.cells, size.runs, size.battles)}</p>}
          {custom && !problemText && <p class="t-caption t-muted">{SHEET.customActive}</p>}
          {problemText && <p class="rs-problem">{problemText}</p>}
          {!problemText && <p class="t-caption t-muted">{SHEET.cached}</p>}
        </div>
        {error && (
          <p class="rs-problem" role="alert">
            {SHEET.startFailed(error)}
          </p>
        )}
      </Sheet>
    </form>
  );
}
