/** The scope of an Versuch behind its disclosure: which missions and difficulties, and which player type is measured again. */
import type { Difficulty } from '../../../../core';
import { toggled, type Scope } from '../../model/versuchScope';
import type { Axes } from '../../pivot';
import { DIFFICULTY_LABEL } from '../../strings/shared';
import { VERSUCH } from '../../strings/versuch';
import { Button } from '../../ui/Button';
import { Segmented } from '../../ui/Segmented';
import './scope.css';

export function scopeSummary(scope: Scope, axes: Axes, playerLabel: (id: string) => string): string {
  const missions = scope.missions.length === axes.nodes.length ? VERSUCH.scopeAllMissions : VERSUCH.scopeMissionCount(scope.missions.length);
  const difficulties = scope.difficulties.length === axes.difficulties.length ? VERSUCH.scopeAllDifficulties : scope.difficulties.map((d) => DIFFICULTY_LABEL[d]).join(', ') || VERSUCH.scopeNone;
  return VERSUCH.scopeSummary(missions, difficulties, playerLabel(scope.player));
}

export function ScopeEditor({ scope, axes, missionName, playerLabel, onChange }: { scope: Scope; axes: Axes; missionName: (id: string) => string; playerLabel: (id: string) => string; onChange: (next: Scope) => void }) {
  return (
    <div class="vsc">
      {axes.players.length > 1 && (
        <div class="vsc-block">
          <h3 class="vsc-title">{VERSUCH.scopePlayer}</h3>
          <Segmented label={VERSUCH.scopePlayer} value={scope.player} options={axes.players.map((p) => ({ value: p, label: playerLabel(p) }))} onChange={(player) => onChange({ ...scope, player })} />
        </div>
      )}
      <div class="vsc-block">
        <h3 class="vsc-title">{VERSUCH.scopeDifficulties}</h3>
        <div class="vsc-checks">
          {axes.difficulties.map((d: Difficulty) => (
            <label class="vsc-check" key={d}>
              <input type="checkbox" checked={scope.difficulties.includes(d)} onChange={() => onChange({ ...scope, difficulties: toggled(scope.difficulties, d, axes.difficulties) })} />
              {DIFFICULTY_LABEL[d]}
            </label>
          ))}
        </div>
      </div>
      <div class="vsc-block">
        <div class="vsc-head">
          <h3 class="vsc-title">{VERSUCH.scopeMissions}</h3>
          <span class="vsc-all">
            <Button variant="text" onClick={() => onChange({ ...scope, missions: [...axes.nodes] })}>
              {VERSUCH.scopeAll}
            </Button>
            <Button variant="text" onClick={() => onChange({ ...scope, missions: [] })}>
              {VERSUCH.scopeNone}
            </Button>
          </span>
        </div>
        <div class="vsc-checks vsc-missions">
          {axes.nodes.map((n) => (
            <label class="vsc-check" key={n}>
              <input type="checkbox" checked={scope.missions.includes(n)} onChange={() => onChange({ ...scope, missions: toggled(scope.missions, n, axes.nodes) })} />
              {missionName(n)}
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
