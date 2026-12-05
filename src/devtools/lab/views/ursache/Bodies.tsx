/** The bodies of the simple detail rows of the Ursache view (level 3). No hooks: they are built only while their row is open. */
import type { CellResult } from '../../../../lab/balanceTypes';
import { corridorWin } from '../../format';
import { armyRows, flagSentences, numberRows, roundsSentence, runRows, sideRows } from '../../model/ursacheDetail';
import { ARMY, NUMBERS, ROUNDS, RUNS, SIDE, URSACHE } from '../../strings/ursache';
import { Bars, RoundBars, WinInterval } from './Charts';

export function RoundsBody({ cell }: { cell: CellResult }) {
  return (
    <div class="uc-body">
      <p>{roundsSentence(cell)}</p>
      <RoundBars dist={cell.stats.turns.dist} mark={cell.stats.turns.p50} unit={ROUNDS.unit} subject={ROUNDS.subject} empty={ROUNDS.empty} caption={ROUNDS.axis} />
    </div>
  );
}

export function SideBody({ cell }: { cell: CellResult }) {
  const rows = sideRows(cell);
  if (!rows.length) return <p class="uc-body t-muted">{SIDE.none}</p>;
  return (
    <div class="uc-body">
      <Bars rows={rows.map((r) => ({ label: r.label, share: r.share, value: r.value }))} />
      <p class="t-caption t-muted">{SIDE.explain}</p>
      {rows.some((r) => r.note) && (
        <ul class="uc-notes">
          {rows.map((r) => (r.note ? <li key={r.id}>{r.note}</li> : null))}
        </ul>
      )}
    </div>
  );
}

export function ArmyBody({ cell }: { cell: CellResult }) {
  return (
    <div class="uc-body">
      <table class="uc-table">
        <thead>
          <tr>
            <th scope="col" />
            <th scope="col">{ARMY.army}</th>
            <th scope="col">{ARMY.enemy}</th>
          </tr>
        </thead>
        <tbody>
          {armyRows(cell).map((r) => (
            <tr key={r.label}>
              <th scope="row">{r.label}</th>
              <td>{r.army}</td>
              <td>{r.enemy}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="t-caption t-muted">{ARMY.powerNote}</p>
      {cell.enemy.note && <p class="t-caption t-muted">{ARMY.note}</p>}
    </div>
  );
}

export function RunsBody({ cell, hrefOf }: { cell: CellResult; hrefOf: (seed: number) => string }) {
  const rows = runRows(cell);
  if (!rows.length) return <p class="uc-body t-muted">{RUNS.none}</p>;
  return (
    <div class="uc-body">
      <div class="uc-scroll" tabIndex={0} role="region" aria-label={URSACHE.allRuns}>
        <table class="uc-table uc-table-runs">
          <thead>
            <tr>
              <th scope="col">{RUNS.run}</th>
              <th scope="col">{RUNS.result}</th>
              <th scope="col" class="uc-num">
                {RUNS.rounds}
              </th>
              <th scope="col" class="uc-num">
                {RUNS.downs}
              </th>
              <th scope="col" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.run}>
                <th scope="row">{r.run}</th>
                <td>{r.result}</td>
                <td class="uc-num">{r.rounds}</td>
                <td class="uc-num">{r.downs}</td>
                <td class="uc-end">
                  {r.canOpen && (
                    <a class="uc-link" href={hrefOf(r.seed)} aria-label={RUNS.openLabel(r.run)}>
                      {RUNS.open}
                    </a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function NumbersBody({ cell, lordDownMax }: { cell: CellResult; lordDownMax: number }) {
  const { stats, verdict } = cell;
  const hints = flagSentences(verdict.flags);
  return (
    <div class="uc-body">
      {stats.arrived > 0 && <WinInterval rate={stats.winRate} ci={stats.winCI} {...(verdict.corridor.winMin !== undefined ? { winMin: verdict.corridor.winMin } : {})} {...(verdict.corridor.winMax !== undefined ? { winMax: verdict.corridor.winMax } : {})} target={corridorWin(verdict.corridor)} />}
      <dl class="uc-facts">
        {numberRows(cell, lordDownMax).map((r) => (
          <div key={r.label} class="uc-fact">
            <dt>{r.label}</dt>
            <dd>{r.value}</dd>
          </div>
        ))}
      </dl>
      <h3 class="uc-h3">{NUMBERS.hints}</h3>
      {hints.length ? (
        <ul class="uc-notes">
          {hints.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
      ) : (
        <p class="t-muted">{NUMBERS.noHints}</p>
      )}
    </div>
  );
}
