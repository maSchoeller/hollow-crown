/** The traffic light: status → word, icon and colours, in ONE place (CSS custom properties in lab.css, `--st-<key>-fg|bg`). */
import type { CellResult } from '../../lab/balanceTypes';
import { REASON_WORDS, STATUS_HELP, STATUS_WORDS } from './text';

export type StatusKey = keyof typeof STATUS_WORDS;

export interface StatusInfo {
  key: StatusKey;
  word: string;
  help: string;
  /** a shape that differs per status, so colour is never the only signal */
  icon: string;
}

const ICONS: Record<StatusKey, string> = { ok: '✓', tooHard: '▲', tooEasy: '▼', unsure: '?', fewArrived: '◔', noData: '–' };

export const statusInfo = (key: StatusKey): StatusInfo => ({ key, word: STATUS_WORDS[key], help: STATUS_HELP[key], icon: ICONS[key] });

export interface CellStatus extends StatusInfo {
  /** the Wilson interval of the win rate crosses a corridor bound: every verdict, also too hard / too easy, is then a guess */
  uncertain: boolean;
  /** the deciding criterion of a too hard / too easy verdict ("viele Niedergestreckte"), empty for the others */
  reason: string;
  /** the word with doubt and reason: "vermutlich zu schwer (viele Niedergestreckte)" */
  phrase: string;
}

/** Decides the verdict's reason from its flags. Pure. */
export function verdictReason(status: string, flags: string[]): string {
  const keys = status === 'tooHard' ? (['win:low', 'downs:high'] as const) : status === 'tooEasy' ? (['win:high', 'downs:low'] as const) : [];
  return keys.filter((k) => flags.includes(k)).map((k) => REASON_WORDS[k]).join(' und ');
}

/**
 * The light of a cell. `fewArrived` (flag `arrival:low`) beats too hard / too easy: only the survivors of the earlier missions are counted
 * (survivor bias), so the rate says little about the mission. `unsure`: the verdict says ok but the interval crosses a corridor bound; too
 * hard / too easy keep their key and carry `uncertain` (badge with "?" and dashed border).
 */
export function cellStatus(c: CellResult): CellStatus {
  const flags = c.verdict.flags;
  const uncertain = flags.includes('win:uncertain');
  const v = c.verdict.status;
  const key: StatusKey = v === 'noData' ? 'noData' : flags.includes('arrival:low') && v !== 'ok' ? 'fewArrived' : v === 'ok' && uncertain ? 'unsure' : v;
  const reason = key === 'tooHard' || key === 'tooEasy' ? verdictReason(key, flags) : '';
  const info = statusInfo(key);
  const doubt = uncertain && (key === 'tooHard' || key === 'tooEasy');
  return { ...info, uncertain, reason, phrase: `${doubt ? 'vermutlich ' : ''}${info.word}${reason ? ` (${reason})` : ''}` };
}

export const STATUS_ORDER: StatusKey[] = ['ok', 'tooEasy', 'tooHard', 'unsure', 'fewArrived', 'noData'];
