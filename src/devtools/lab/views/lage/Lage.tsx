/**
 * The Lage view: is the game in balance? Answer line, findings, matrix (or the campaign strip), player and mode in the toolbar, the
 * selected cell in the inspector. Everything it shows follows from the route; the root holds no state and no hooks.
 */
import { num, pct } from '../../format';
import type { CellInfo } from '../../model/cells';
import { missionName, playerName } from '../../model/labels';
import { extraForMode, lageModel, playerRows, type CellPos, type LageMode } from '../../model/lageGrid';
import type { RunViewProps } from '../../shell/contract';
import { InspectorSlot, ToolbarSlot } from '../../shell/slots';
import { requestNewRun } from '../../requestRun';
import { LAGE } from '../../strings/lage';
import { ATTRITION_WORD, DIFFICULTY_LABEL, STATE_WORD, WORD } from '../../strings/shared';
import { Button } from '../../ui/Button';
import { Glyph } from '../../ui/Glyph';
import { Segmented } from '../../ui/Segmented';
import { EmptyState } from '../../ui/States';
import { LageFindings } from './LageFindings';
import { LageGrid, type CellView } from './LageGrid';
import { LageInspector } from './LageInspector';
import './lage.css';

const glyphOf = (c: CellInfo, size: number) => <Glyph state={c.state.key} {...(c.state.lean ? { lean: c.state.lean } : {})} {...(c.attrition ? { attrition: true } : {})} size={size} label={false} />;
const stateWord = (c: CellInfo): string => `${STATE_WORD[c.state.key]}${c.attrition ? `, ${ATTRITION_WORD}` : ''}`;
const rateOf = (c: CellInfo): string => (c.state.key === 'keineDaten' ? LAGE.noRate : pct(c.cell.stats.winRate));

export function Lage({ route, navigate, hrefFor, meta, run }: RunViewProps) {
  const model = lageModel({
    exp: run.exp,
    axes: run.axes,
    reference: run.reference,
    stale: run.stale,
    finishedAt: run.entry.finishedAt,
    now: Date.now(),
    meta,
    sel: { player: route.player, mission: route.mission, difficulty: route.difficulty, extra: route.extra },
  });
  const { grid, mode, player, selected } = model;
  const mission = (id: string): string => missionName(meta, id);
  const at: CellPos | undefined = route.mission && route.difficulty ? { mission: route.mission, difficulty: route.difficulty } : undefined;
  const clear = (): void => navigate({ clear: ['mission', 'difficulty'] }, { replace: true });
  const select = (p: CellPos): void => navigate(p, { replace: true });
  const open = (p: CellPos): void => navigate({ view: 'ursache', ...p });
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && at) {
      e.preventDefault();
      clear();
    }
  };

  const matrixView = (c: CellInfo): CellView => ({
    body: (
      <>
        {glyphOf(c, 20)}
        <span class={c.state.key === 'kaumErreicht' ? 'lgrid-rate-muted' : undefined}>{rateOf(c)}</span>
      </>
    ),
    label: LAGE.ariaCell(mission(c.mission), DIFFICULTY_LABEL[c.difficulty], rateOf(c), stateWord(c)),
    title: stateWord(c),
  });
  const campaignView = (c: CellInfo, r: number, col: number): CellView => {
    const s = model.campaign?.[r]?.[col];
    if (!s) return { body: <>{glyphOf(c, 16)}<span>{LAGE.noRate}</span></>, label: LAGE.ariaCell(mission(c.mission), DIFFICULTY_LABEL[c.difficulty], LAGE.noRate, stateWord(c)), title: stateWord(c) };
    const level = s.levelOff ? LAGE.campaignLevelOff(num(s.level), num(s.expected, 0)) : LAGE.campaignLevel(num(s.level));
    return {
      body: (
        <>
          {glyphOf(c, 16)}
          <span class="lgrid-stack">
            <b>{level}</b>
            <span class="lgrid-sub">
              <span>{LAGE.campaignAlive(pct(s.alive))}</span>
              {s.deathsSoFar !== undefined && <span>{LAGE.campaignDeaths(num(s.deathsSoFar))}</span>}
            </span>
          </span>
        </>
      ),
      label: LAGE.campaignAria(mission(c.mission), DIFFICULTY_LABEL[c.difficulty], num(s.level), pct(s.alive), s.deathsSoFar === undefined ? LAGE.noRate : num(s.deathsSoFar)),
      title: stateWord(c),
    };
  };

  const toolbar = (
    <ToolbarSlot>
      {model.players.length > 1 && <Segmented label={LAGE.playerLabel} value={player} options={model.players.map((p) => ({ value: p, label: playerName(meta, p) }))} onChange={(p) => navigate({ player: p })} />}
      <Segmented<LageMode>
        label={LAGE.modeLabel}
        value={mode}
        options={[
          { value: 'matrix', label: LAGE.modeMatrix },
          { value: 'kampagne', label: LAGE.modeCampaign },
        ]}
        onChange={(m) => navigate({ extra: extraForMode(m) })}
      />
    </ToolbarSlot>
  );
  const inspector = (
    <InspectorSlot>
      <LageInspector meta={meta} selected={selected} missing={model.selectionMissing} grid={grid} player={player} byPlayer={selected ? playerRows(run.exp, model.players, { mission: selected.mission, difficulty: selected.difficulty }) : []} hrefFor={hrefFor} onClear={clear} />
    </InspectorSlot>
  );

  if (!model.cells.length)
    return (
      <div class="lage" onKeyDown={onKeyDown}>
        {toolbar}
        {inspector}
        <EmptyState
          title={LAGE.emptyPlayerTitle}
          text={LAGE.emptyPlayerText}
          action={
            player !== run.reference ? (
              <Button variant="primary" onClick={() => navigate({ player: run.reference })}>
                {LAGE.emptyPlayerAction}
              </Button>
            ) : (
              <Button variant="primary" onClick={() => requestNewRun('overview')}>
                {WORD.startRun}
              </Button>
            )
          }
        />
      </div>
    );

  return (
    <div class="lage" onKeyDown={onKeyDown}>
      {toolbar}
      {inspector}
      <h1 class="t-large lage-answer">{model.answer}</h1>
      <LageFindings findings={model.findings} answer={model.answer} missionLabel={mission} hrefFor={hrefFor} />
      {mode === 'matrix' && <LageGrid grid={grid} label={LAGE.matrixLabel} missionLabel={mission} selected={at} cellView={matrixView} onSelect={select} onOpen={open} />}
      {mode === 'kampagne' && model.campaign && (
        <>
          <LageGrid grid={grid} label={LAGE.campaignLabel} missionLabel={mission} selected={at} cellView={campaignView} onSelect={select} onOpen={open} variant="campaign" />
          <p class="lgrid-legend t-caption t-muted">{LAGE.campaignLegend}</p>
        </>
      )}
      {mode === 'kampagne' && !model.campaign && (
        <EmptyState
          title={LAGE.emptyCampaignTitle}
          text={LAGE.emptyCampaignText}
          action={
            <Button variant="primary" onClick={() => requestNewRun('overview')}>
              {WORD.startRun}
            </Button>
          }
        />
      )}
    </div>
  );
}
