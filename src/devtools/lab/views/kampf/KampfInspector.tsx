/**
 * The inspector of the Kampf view. Level two: the chosen unit (or the battle) with at most four numbers, and the AI's reason as one sentence.
 * Level three behind closed rows: how the AI rated, who did what, who fell, goals, the key to the board.
 */
import type { BattleRecord, Frame } from '../../../../lab/balanceTypes';
import { battleFacts, reasonOf, signed, unitFacts } from '../../model/kampf';
import { sideDoneAt } from '../../model/kampfReading';
import { terrainLook } from '../../model/kampfBoard';
import { KAMPF } from '../../strings/kampf';
import { Button } from '../../ui/Button';
import { Disclosure } from '../../ui/Disclosure';
import { ListRow } from '../../ui/ListRow';
import { Metrics } from '../../ui/Metric';
import './inspector.css';

export interface KampfInspectorProps {
  rec: BattleRecord;
  frame: Frame;
  frameIndex: number;
  selected: string | undefined;
  onSelect: (uid: string | undefined) => void;
  onJump: (frame: number) => void;
}

function UnitHead({ rec, frame, selected, onSelect }: Pick<KampfInspectorProps, 'rec' | 'frame' | 'selected' | 'onSelect'>) {
  const I = KAMPF.inspector;
  const u = unitFacts(rec, frame, selected);
  if (!u) {
    const f = battleFacts(rec);
    return (
      <section class="kins-block">
        <h2 class="t-title">{I.battle}</h2>
        <Metrics
          variant="grid"
          items={[
            { value: `${f.rounds}`, label: I.metrics.rounds },
            { value: `${f.downs}`, label: I.metrics.downs },
            { value: `${f.deaths}`, label: I.metrics.deaths },
            { value: `${f.foesAtEnd}`, label: I.metrics.foes },
          ]}
        />
        <p class="t-muted kins-hint">{I.nobody}</p>
      </section>
    );
  }
  return (
    <section class="kins-block">
      <h2 class="t-title">{u.unit.name}</h2>
      <p class="t-caption t-muted">
        {I.unitLine(u.unit.className, u.unit.level, u.side)}
        {u.stateWord && ` · ${u.stateWord}`}
      </p>
      <Metrics
        variant="grid"
        items={[
          { value: `${u.hp}/${u.maxHp}`, label: I.hp },
          { value: `${u.x}, ${u.y}`, label: I.at },
          { value: `${u.dealt}`, label: I.dealt },
          { value: `${u.taken}`, label: I.taken },
        ]}
      />
      <Button variant="text" onClick={() => onSelect(undefined)}>
        {I.clear}
      </Button>
    </section>
  );
}

export function KampfInspector({ rec, frame, frameIndex, selected, onSelect, onJump }: KampfInspectorProps) {
  const I = KAMPF.inspector;
  const M = KAMPF.more;
  const reason = reasonOf(rec, frame);
  const sideDone = sideDoneAt(rec, frameIndex);
  const unitRows = rec.summary.perUnit;
  const losses = rec.summary.losses;
  const side = rec.map.objectives.text.side;
  return (
    <div class="kins">
      <UnitHead rec={rec} frame={frame} selected={selected} onSelect={onSelect} />

      <section class="kins-block">
        <h2 class="t-title">{I.reasonTitle}</h2>
        {reason ? (
          <>
            <p class="kins-reason">
              <strong>{reason.actorName}:</strong> {reason.sentence}
            </p>
            {selected !== reason.actor && reason.actor && (
              <Button variant="text" onClick={() => onSelect(reason.actor)}>
                {reason.actorName}
              </Button>
            )}
          </>
        ) : (
          <p class="t-muted">{I.noReason}</p>
        )}
      </section>

      <div class="kins-more">
        {reason && (reason.more.length > 0 || reason.parts.length > 0) && (
          <Disclosure title={M.howAi}>
            {reason.parts.length > 0 && (
              <>
                <h3 class="t-caption t-muted">{M.parts}</h3>
                <ul class="kins-parts">
                  {reason.parts.map((p) => (
                    <li key={p.key}>
                      <span>{p.word}</span>
                      <b>{signed(p.value)}</b>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {reason.more.length > 0 && (
              <>
                <h3 class="t-caption t-muted">{M.lines}</h3>
                <ul class="kins-lines">
                  {reason.more.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </>
            )}
          </Disclosure>
        )}
        <Disclosure title={M.who} summary={M.whoSummary(unitRows.length)}>
          <ul class="kins-list">
            {unitRows.map((s) => (
              <li key={s.uid}>
                <ListRow
                  onClick={() => onSelect(s.uid)}
                  title={s.name}
                  subtitle={`${s.damageDealt} ${I.dealt.toLowerCase()}, ${s.damageTaken} ${I.taken.toLowerCase()}`}
                  trailing={s.fate ? (KAMPF.fate[s.fate] ?? s.fate) : ''}
                  selected={s.uid === selected}
                  chevron={false}
                />
              </li>
            ))}
          </ul>
        </Disclosure>
        <Disclosure title={M.losses} summary={M.lossesSummary(losses.filter((l) => !l.afterDown).length)}>
          {losses.length === 0 ? (
            <p class="t-muted">{M.lossesNone}</p>
          ) : (
            <ul class="kins-list">
              {losses.map((l, i) => (
                <li key={i}>
                  <ListRow
                    onClick={() => onJump(l.frame)}
                    title={M.lossLine(l.name, l.turn, l.byName, KAMPF.causes[l.cause] ?? l.cause)}
                    subtitle={l.afterDown ? M.lossAfter : l.kind === 'died' ? M.lossDied : M.lossDowned}
                    chevron={false}
                  />
                </li>
              ))}
            </ul>
          )}
        </Disclosure>
        <Disclosure title={M.goals}>
          <p>
            <b>{M.goal}:</b> {rec.map.objectives.text.victory}
          </p>
          {side.length > 0 && (
            <>
              <h3 class="t-caption t-muted">{M.sideTitle}</h3>
              <ul class="kins-lines">
                {side.map((s) => (
                  <li key={s.id}>
                    {s.text} <span class="t-muted">({sideDone.has(s.id) ? M.sideDone : M.sideOpen})</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Disclosure>
        <Disclosure title={M.legend}>
          <ul class="kins-lines">
            {Object.values(KAMPF.legend).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <h3 class="t-caption t-muted">{KAMPF.terrain.title}</h3>
          <ul class="kins-lines">
            {rec.map.legend.map((t) => {
              const look = terrainLook(t);
              const facts = [t.defence ? `${KAMPF.terrain.defence} +${t.defence}` : '', t.avoid ? `${KAMPF.terrain.avoid} +${t.avoid}` : '', t.heal ? `${KAMPF.terrain.heal} ${t.heal}` : '', look.kind === 'blocked' ? KAMPF.terrain.blocked : ''].filter(Boolean);
              return (
                <li key={t.id}>
                  {look.glyph && <b class="kins-glyph">{look.glyph}</b>}
                  {t.name}
                  {facts.length > 0 && <span class="t-muted"> · {facts.join(' · ')}</span>}
                </li>
              );
            })}
          </ul>
        </Disclosure>
      </div>
    </div>
  );
}
