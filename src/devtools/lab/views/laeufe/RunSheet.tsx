/**
 * PLACEHOLDER of the "Lauf starten" sheet (stage 1): the shell opens `RunSheet` from the primary toolbar button, the old dialog sits inside.
 * The Läufe author replaces this file with the new sheet (presets first, custom scope behind a disclosure) and keeps the props.
 */
import type { LabMeta } from '../../../../lab/balanceApi';
import { LegacyFrame } from '../../shell/legacy';
import type { ViewProps } from '../../shell/contract';
import { NewRunDialog } from '../../NewRunDialog';

export interface RunSheetProps {
  meta: LabMeta;
  /** a preset id the sheet opens on (from `requestNewRun(preset)`) */
  preset?: string;
  /** called when the sheet closes; `jobId` is set when a run was started */
  onClose: (jobId?: string) => void;
  /** only for the placeholder's bridge */
  view: ViewProps;
}

export function RunSheet({ meta, preset, onClose, view }: RunSheetProps) {
  return (
    <LegacyFrame props={view} tabs={['uebersicht']}>
      {() => <NewRunDialog meta={meta} {...(preset ? { preset } : {})} onClose={onClose} />}
    </LegacyFrame>
  );
}
