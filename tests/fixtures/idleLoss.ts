import { applyCommand, reachable, type BattleState, type Command, type GameData } from '../../src/core';

/**
 * A player who loses on purpose (hard, no last stand): ends every phase and, from round 4 on, walks the lord up to the nearest foe.
 * Since 2026-12-05 the hard foes of the prologue are at -13 % and no longer beat a fully idle company, so the helper walks the lord into them. Returns the log for replays.
 */
export function loseBattle(data: GameData, start: BattleState, cap = 300): { state: BattleState; log: Command[] } {
  let state = start;
  const log: Command[] = [];
  const push = (cmd: Command): void => {
    state = applyCommand(data, state, cmd).state;
    log.push(cmd);
  };
  for (let i = 0; i < cap && !state.outcome; i++) {
    const lord = state.units.find((u) => u.id === 'avatar' && u.pos && !u.downed && !u.gone);
    if (lord && state.turn >= 4 && !state.outcome) {
      const foes = state.units.filter((u) => u.team === 'enemy' && u.pos && !u.downed && !u.gone);
      const d = (p: [number, number], q: [number, number]) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
      const near = foes.sort((a, b) => d(lord.pos as [number, number], a.pos as [number, number]) - d(lord.pos as [number, number], b.pos as [number, number]))[0];
      if (near) {
        const tiles = [...reachable(data, state, lord).values()].map((n) => n.pos);
        tiles.sort((a, b) => d(a as [number, number], near.pos as [number, number]) - d(b as [number, number], near.pos as [number, number]));
        const to = tiles[0];
        if (to && (to[0] !== lord.pos![0] || to[1] !== lord.pos![1])) push({ type: 'move', unit: lord.uid, to });
      }
    }
    if (!state.outcome) push({ type: 'endPhase' });
  }
  return { state, log };
}
