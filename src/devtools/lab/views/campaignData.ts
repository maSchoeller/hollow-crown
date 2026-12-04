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
      steps.push({ node, cell, level: cell.army.levelAvg, expected: cell.army.expectedLevel, gap, levelOff: Math.abs(gap) > meta.levelTolerance, status: cellStatus(cell).key });
    }
    if (steps.length) out.push({ player, steps });
  }
  return out;
}

/** The words about one player: missions where the army is off the expected level, and missions outside the win/downs corridor. */
export function outsideSentences(p: CampaignPlayer, tolerance: number): { level: string[]; verdict: string[] } {
  const level = p.steps
    .filter((s) => s.levelOff)
    .map((s) => `${s.node.name}: Armee ${num(s.level)} statt ${s.expected} (${s.gap > 0 ? '+' : '−'}${num(Math.abs(s.gap))}, ${s.gap > 0 ? 'zu stark' : 'zu schwach'}; erlaubt ±${num(tolerance)})`);
  const verdict = p.steps
    .filter((s) => s.status === 'tooHard' || s.status === 'tooEasy')
    .map((s) => {
      const why = s.cell.verdict.flags.filter((f) => !f.startsWith('level:') && f !== 'win:uncertain' && FLAG_TEXT[f]).map((f) => FLAG_TEXT[f]!.charAt(0).toLowerCase() + FLAG_TEXT[f]!.slice(1));
      return `${s.node.name}: ${s.status === 'tooHard' ? 'zu schwer' : 'zu leicht'}, Siegquote ${pct(s.cell.stats.winRate)}${why.length ? ` – ${why.join('; ')}` : ''}`;
    });
  return { level, verdict };
}
