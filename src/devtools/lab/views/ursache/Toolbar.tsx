/** Toolbar of the Ursache view: previous and next mission, mission, difficulty, player. Every change is a route. */
import type { LabMeta } from '../../../../lab/balanceApi';
import { missionName, playerName } from '../../model/labels';
import type { RoutePatch } from '../../model/route';
import type { Resolved } from '../../model/ursache';
import { DIFFICULTY_LABEL } from '../../strings/shared';
import { URSACHE } from '../../strings/ursache';
import { IconButton } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Segmented } from '../../ui/Segmented';
import { Select } from '../../ui/Select';

export function UrsacheToolbar({ r, meta, navigate }: { r: Resolved; meta: LabMeta; navigate: (patch: RoutePatch) => void }) {
  const sel = r.selection;
  if (!sel) return null;
  return (
    <>
      <div class="uc-nav" role="group" aria-label={URSACHE.missionLabel}>
        <IconButton label={URSACHE.previous} disabled={!r.prev} onClick={() => r.prev && navigate({ mission: r.prev })}>
          <Icon name="back" />
        </IconButton>
        <label class="uc-select-wrap">
          <Select variant="bare" class="uc-select" label={URSACHE.missionLabel} value={sel.mission} onChange={(mission) => navigate({ mission })}>
            {r.missions.map((m) => (
              <option key={m} value={m}>
                {missionName(meta, m)}
              </option>
            ))}
          </Select>
        </label>
        <IconButton label={URSACHE.next} disabled={!r.next} onClick={() => r.next && navigate({ mission: r.next })}>
          <Icon name="next" />
        </IconButton>
      </div>
      <Segmented
        label={URSACHE.difficultyLabel}
        value={sel.difficulty}
        options={r.difficulties.map((d) => ({ value: d, label: DIFFICULTY_LABEL[d], disabled: !r.cells.some((c) => c.mission === sel.mission && c.difficulty === d) }))}
        onChange={(d) => navigate({ difficulty: d })}
      />
      {r.players.length > 1 && (
        <Select variant="bare" class="uc-select" label={URSACHE.playerLabel} value={sel.player} onChange={(p) => navigate({ player: p })}>
          {r.players.map((p) => (
            <option key={p} value={p}>
              {playerName(meta, p)}
            </option>
          ))}
        </Select>
      )}
    </>
  );
}
