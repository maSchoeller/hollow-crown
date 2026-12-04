/** "Kampagne": per player the way through the missions of an act (army level before each mission, win rate, downs, lord down). Pure. */
import type { Difficulty } from '../../../core';
import type { LabMeta, MetaNode } from '../../../lab/balanceApi';
import type { CellResult, ExperimentResult } from '../../../lab/balanceTypes';
import { cellStatus, type StatusKey } from '../status';
import { num, pct } from '../format';
import { FLAG_TEXT } from '../text';

export interface CampaignStep {
  node: MetaNode;
  cell: CellResult;
  /** mean army level before the mission */
  level: number;
  expected: number;
  /** level − expected */
  gap: number;
  /** outside ± levelTolerance */
  levelOff: boolean;
  status: StatusKey;
  /** status word with doubt and reason */
  phrase: string;
}

export interface CampaignPlayer {
  player: string;
  steps: CampaignStep[];
}

/** Armies of kind `campaign` as the experiment names them (the axis value of the army). */
export function campaignArmies(exp: ExperimentResult): string[] {
  return [...new Set(exp.cells.filter((c) => c.spec.army.kind === 'campaign').map((c) => c.axes.army))];
}

/** The story missions the experiment covers with campaign armies, in the order of the content. */
export function campaignNodes(exp: ExperimentResult, meta: LabMeta): MetaNode[] {
  const have = new Set(exp.cells.filter((c) => c.spec.army.kind === 'campaign').map((c) => c.axes.node));
  return meta.nodes.filter((n) => n.kind === 'story' && have.has(n.id));
}

export function campaignPlayers(exp: ExperimentResult, meta: LabMeta, difficulty: Difficulty, army: string, overrides: string): CampaignPlayer[] {
  const nodes = campaignNodes(exp, meta);
  const players = [...new Set(exp.cells.map((c) => c.axes.player))];
  const out: CampaignPlayer[] = [];
  for (const player of players) {
    const steps: CampaignStep[] = [];
    for (const node of nodes) {
      const cell = exp.cells.find((c) => c.axes.node === node.id && c.axes.difficulty === difficulty && c.axes.player === player && c.axes.army === army && (c.axes.overrides ?? '') === overrides);
      if (!cell || !cell.stats.arrived) continue;
      const gap = cell.army.levelAvg - cell.army.expectedLevel;
      steps.push({ node, cell, level: cell.army.levelAvg, expected: cell.army.expectedLevel, gap, levelOff: Math.abs(gap) > meta.levelTolerance, status: cellStatus(cell).key, phrase: cellStatus(cell).phrase });
    }
    if (steps.length) out.push({ player, steps });
  }
  return out;
}

/** Flags whose meaning the status phrase already carries, or that belong to the level line instead. */
const SKIP_FLAGS = new Set(['win:low', 'win:high', 'downs:low', 'downs:high', 'win:uncertain', 'arrival:low']);

/** The words about one player: missions where the army is off the expected level, and missions outside the win/downs corridor. */
export function outsideSentences(p: CampaignPlayer, tolerance: number): { level: string[]; verdict: string[] } {
  const level = p.steps
    .filter((s) => s.levelOff)
    .map((s) => {
      // a deviation within 0.05 of the tolerance would read "+1,0 ... erlaubt ±1,0": show two decimals then
      const near = Math.round(Math.abs(s.gap) * 10) / 10 <= tolerance;
      const d = near ? 2 : 1;
      return `${s.node.name}: Armee ${num(s.level, d)} statt ${s.expected} (${s.gap > 0 ? '+' : '−'}${num(Math.abs(s.gap), d)}, ${s.gap > 0 ? 'zu stark' : 'zu schwach'}; erlaubt ±${num(tolerance)})`;
    });
  const verdict = p.steps
    .filter((s) => s.status === 'tooHard' || s.status === 'tooEasy' || s.status === 'fewArrived')
    .map((s) => {
      const st = s.cell.stats;
      if (s.status === 'fewArrived') return `${s.node.name}: nur ${st.arrived} von ${st.n} Läufen angekommen, die Siegquote ${pct(st.winRate)} zählt nur diese Überlebenden und sagt wenig über die Mission`;
      const why = s.cell.verdict.flags.filter((f) => !f.startsWith('level:') && !SKIP_FLAGS.has(f) && FLAG_TEXT[f]).map((f) => FLAG_TEXT[f]!);
      const arrived = st.arrived < st.n ? `, ${st.arrived} von ${st.n} Läufen angekommen` : '';
      return `${s.node.name}: ${s.phrase}, Siegquote ${pct(st.winRate)}${arrived}${why.length ? ` – ${why.join('; ')}` : ''}`;
    });
  return { level, verdict };
}
