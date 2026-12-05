/** The five view roots the shell mounts. A view author replaces the file behind their import and nothing else here. */
import type { ComponentType } from 'preact';
import type { ViewId } from '../model/route';
import { Kampf } from '../views/kampf/Kampf';
import { Laeufe } from '../views/laeufe/Laeufe';
import { Lage } from '../views/lage/Lage';
import { Ursache } from '../views/ursache/Ursache';
import { Versuch } from '../views/versuch/Versuch';
import type { RunViewProps, ViewProps } from './contract';

export type ViewEntry = { needsRun: true; Root: ComponentType<RunViewProps> } | { needsRun: false; Root: ComponentType<ViewProps> };

/** `needsRun`: the shell shows loading, empty and error states and mounts the root only with a loaded run. */
export const VIEWS: Record<ViewId, ViewEntry> = {
  lage: { needsRun: true, Root: Lage },
  ursache: { needsRun: true, Root: Ursache },
  versuch: { needsRun: false, Root: Versuch },
  kampf: { needsRun: false, Root: Kampf },
  laeufe: { needsRun: false, Root: Laeufe },
};
