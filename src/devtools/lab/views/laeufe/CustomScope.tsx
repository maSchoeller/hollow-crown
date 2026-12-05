/** The own scope of a run, inside the disclosure of the sheet: missions, difficulties, player types, army, number of runs, start value. */
import type { LabMeta } from '../../../../lab/balanceApi';
import { ARMY_CHOICES, RUN_CHOICES, toggled, type ArmyChoice, type CustomScope } from '../../model/laeufeSheet';
import { SHEET } from '../../strings/laeufe';
import { Button } from '../../ui/Button';
import { Segmented } from '../../ui/Segmented';

const ARMY_TEXT: Record<ArmyChoice, string> = { campaign: SHEET.armyCampaign, fresh: SHEET.armyFresh, chain: SHEET.armyChain };

interface Props {
  meta: LabMeta;
  scope: CustomScope;
  onChange: (next: CustomScope) => void;
}

export function CustomScopeFields({ meta, scope, onChange }: Props) {
  const set = (patch: Partial<CustomScope>) => onChange({ ...scope, ...patch });
  const allNodes = meta.nodes.map((n) => n.id);
  const story = meta.nodes.filter((n) => n.kind === 'story').map((n) => n.id);
  const allDifficulties = meta.difficulties.map((d) => d.id);
  const allPlayers = meta.profiles.map((p) => p.id);
  return (
    <div class="rs-scope">
      <p class="t-muted">{SHEET.customHint}</p>

      <fieldset class="rs-group">
        <legend class="rs-legend">{SHEET.missions}</legend>
        <div class="rs-tools">
          <Button variant="text" onClick={() => set({ nodes: story })}>
            {SHEET.allStory}
          </Button>
          <Button variant="text" onClick={() => set({ nodes: [] })}>
            {SHEET.none}
          </Button>
        </div>
        <div class="rs-checks rs-checks-2">
          {meta.nodes.map((n) => (
            <label key={n.id} class="rs-check">
              <input type="checkbox" checked={scope.nodes.includes(n.id)} onChange={() => set({ nodes: toggled(scope.nodes, n.id, allNodes) })} />
              <span>
                {n.name}
                {n.kind === 'side' && <span class="rs-note">{SHEET.sideMission}</span>}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset class="rs-group">
        <legend class="rs-legend">{SHEET.difficulties}</legend>
        <div class="rs-checks">
          {meta.difficulties.map((d) => (
            <label key={d.id} class="rs-check">
              <input type="checkbox" checked={scope.difficulties.includes(d.id)} onChange={() => set({ difficulties: toggled(scope.difficulties, d.id, allDifficulties) })} />
              <span>{d.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset class="rs-group">
        <legend class="rs-legend">{SHEET.players}</legend>
        <div class="rs-checks rs-checks-2">
          {meta.profiles.map((p) => (
            <label key={p.id} class="rs-check">
              <input type="checkbox" checked={scope.players.includes(p.id)} onChange={() => set({ players: toggled(scope.players, p.id, allPlayers) })} />
              <span>
                {p.label}
                {p.reference && <span class="rs-note">{SHEET.referenceMark}</span>}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset class="rs-group">
        <legend class="rs-legend">{SHEET.armies}</legend>
        <div class="rs-checks">
          {ARMY_CHOICES.map((a) => (
            <label key={a} class="rs-check">
              <input type="checkbox" checked={scope.armies.includes(a)} onChange={() => set({ armies: toggled(scope.armies, a, ARMY_CHOICES) })} />
              <span>{ARMY_TEXT[a]}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div class="rs-group">
        <span class="rs-legend">{SHEET.runsPerCell}</span>
        <Segmented
          label={SHEET.runsLabel}
          value={String(scope.runs)}
          options={RUN_CHOICES.filter((n) => n <= meta.limits.maxRuns).map((n) => ({ value: String(n), label: String(n) }))}
          onChange={(v) => set({ runs: Number(v) })}
        />
      </div>

      <label class="rs-group rs-field">
        <span class="rs-legend">{SHEET.startValue}</span>
        <input class="rs-input" type="number" inputMode="numeric" min={0} step={1} value={scope.seed} onInput={(e) => set({ seed: Math.max(0, Math.round(Number((e.target as HTMLInputElement).value) || 0)) })} />
        <span class="t-caption t-muted">{SHEET.startValueHint}</span>
      </label>
    </div>
  );
}
