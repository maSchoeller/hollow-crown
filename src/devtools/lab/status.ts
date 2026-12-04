/** The traffic light: status → word, icon and colours, in ONE place (CSS custom properties in lab.css, `--st-<key>-fg|bg`). */
import type { CellResult } from '../../lab/balanceTypes';
import { STATUS_HELP, STATUS_WORDS } from './text';

export type StatusKey = keyof typeof STATUS_WORDS;

export interface StatusInfo {
  key: StatusKey;
  word: string;
  help: string;
  /** a shape that differs per status, so colour is never the only signal */
  icon: string;
}

const ICONS: Record<StatusKey, string> = { ok: '✓', tooHard: '▲', tooEasy: '▼', unsure: '?', noData: '–' };

export const statusInfo = (key: StatusKey): StatusInfo => ({ key, word: STATUS_WORDS[key], help: STATUS_HELP[key], icon: ICONS[key] });

/** `unsure`: the verdict says ok but the Wilson interval crosses a corridor bound. Too hard/easy stay, `uncertain` marks the doubt. */
export function cellStatus(c: CellResult): StatusInfo & { uncertain: boolean } {
  const uncertain = c.verdict.flags.includes('win:uncertain');
  const key: StatusKey = c.verdict.status === 'noData' ? 'noData' : c.verdict.status === 'ok' && uncertain ? 'unsure' : c.verdict.status;
  return { ...statusInfo(key), uncertain };
}

export const STATUS_ORDER: StatusKey[] = ['ok', 'tooEasy', 'tooHard', 'unsure', 'noData'];
