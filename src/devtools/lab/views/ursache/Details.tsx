/** The closed rows of level 3. Every row builds its body only when opened, so nothing heavy is drawn or loaded until asked for. */
import type { Difficulty } from '../../../../core';
import type { ExperimentListEntry, LabMeta } from '../../../../lab/balanceApi';
import type { ExperimentResult } from '../../../../lab/balanceTypes';
import type { CellInfo } from '../../model/cells';
import { battlePatch, type Selection } from '../../model/ursache';
import { lostCount, roundsMiddle } from '../../model/ursacheDetail';
import type { RoutePatch } from '../../model/route';
import { URSACHE } from '../../strings/ursache';
import { Disclosure } from '../../ui/Disclosure';
import { ArmyBody, NumbersBody, RoundsBody, RunsBody, SideBody } from './Bodies';
import { LevelBody } from './LevelBody';
import { WhyBody } from './WhyBody';

export interface DetailsProps {
  exp: ExperimentResult;
  info: CellInfo;
  sel: Selection;
  meta: LabMeta;
  experiments: ExperimentListEntry[];
  hrefFor: (patch: RoutePatch) => string;
}

export function Details({ exp, info, sel, meta, experiments, hrefFor }: DetailsProps) {
  const cell = info.cell;
  const lost = lostCount(cell);
  const mid = roundsMiddle(cell);
  const difficulty: Difficulty = sel.difficulty;
  return (
    <div class="uc-discs">
      <Disclosure title={URSACHE.whoFalls} {...(lost ? { summary: URSACHE.lostSummary(lost) } : {})}>
        <WhyBody exp={exp} cell={cell} />
      </Disclosure>
      <Disclosure title={URSACHE.rounds} {...(mid !== undefined ? { summary: URSACHE.roundsSummary(mid) } : {})}>
        <RoundsBody cell={cell} />
      </Disclosure>
      <Disclosure title={URSACHE.sideGoals} {...(Object.keys(cell.stats.side).length ? { summary: String(Object.keys(cell.stats.side).length) } : {})}>
        <SideBody cell={cell} />
      </Disclosure>
      <Disclosure title={URSACHE.levelCurve}>
        <LevelBody mission={sel.mission} difficulty={difficulty} experiments={experiments} meta={meta} />
      </Disclosure>
      <Disclosure title={URSACHE.armyAndEnemy}>
        <ArmyBody cell={cell} />
      </Disclosure>
      <Disclosure title={URSACHE.allRuns} {...(cell.runs.length ? { summary: URSACHE.runsSummary(cell.runs.length) } : {})}>
        <RunsBody cell={cell} hrefOf={(seed) => hrefFor(battlePatch(sel, seed))} />
      </Disclosure>
      <Disclosure title={URSACHE.allNumbers}>
        <NumbersBody cell={cell} lordDownMax={meta.lordDownMax} />
      </Disclosure>
    </div>
  );
}
