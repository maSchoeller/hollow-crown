import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import {
  applyCommand,
  autoCommand,
  autoplay,
  beginBattle,
  firstNode,
  newCampaign,
  stateHash,
  type AiDecision,
  type AutoStep,
  type BattleState,
  type GameData,
} from '../../src/core';

let data: GameData;
let start: BattleState;

beforeAll(() => {
  data = loadContentFromDisk().data;
  const c = newCampaign(data, 5, { difficulty: 'normal', deathMode: 'standard' }, { name: 'Rhen', pronoun: 'they', portrait: 'avatar_a', affinity: 'wind' });
  start = beginBattle(data, c, firstNode(data).id, c.roster.map((u) => u.id)).state;
});

function traced(maxCommands?: number) {
  const steps: AutoStep[] = [];
  let started: BattleState | undefined;
  const r = autoplay(data, start, maxCommands, undefined, { onStart: (s) => (started = s), onStep: (st) => steps.push(st) });
  return { r, steps, started };
}

describe('autoplay trace', () => {
  it('yields the same log, events and final state with and without a trace', () => {
    const plain = autoplay(data, start);
    const { r } = traced();
    expect(r.log).toEqual(plain.log);
    expect(r.events).toEqual(plain.events);
    expect(stateHash(r.state)).toBe(stateHash(plain.state));
    expect(r.stopped).toBe(plain.stopped);
  });

  it('reports one step per command and the events partition the flat list', () => {
    const { r, steps, started } = traced();
    expect(started).toBe(start);
    expect(steps).toHaveLength(r.log.length);
    expect(steps.map((s) => s.index)).toEqual(r.log.map((_, i) => i));
    expect(steps.map((s) => s.command)).toEqual(r.log);
    expect(steps.flatMap((s) => s.events)).toEqual(r.events);
    expect(steps[steps.length - 1]!.state).toBe(r.state);
    expect(steps[0]!.turn).toBe(start.turn);
    expect(steps.every((s) => s.phase === 'player')).toBe(true);
  });

  it('replaying start and log through applyCommand reproduces every state hash', () => {
    const { steps } = traced();
    let s = start;
    for (const st of steps) {
      s = applyCommand(data, s, st.command).state;
      expect(stateHash(s)).toBe(stateHash(st.state));
    }
  });

  it('explains every command, attacks with a score breakdown that adds up', () => {
    const { steps } = traced();
    expect(steps.every((s) => s.decision)).toBe(true);
    expect(steps.filter((s) => s.command.type === 'endPhase').every((s) => s.decision!.kind === 'endPhase')).toBe(true);
    const attacks = steps.map((s) => s.decision!).filter((d): d is AiDecision => d.kind === 'attack');
    expect(attacks.length).toBeGreaterThan(0);
    for (const d of attacks) {
      expect(d.unit).toBeTruthy();
      expect(d.target).toBeTruthy();
      const sum = Object.values(d.parts!).reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(d.score!, 6);
      expect(d.parts).toHaveProperty('threat');
      for (const o of d.rejected ?? []) expect(o.score).toBeLessThanOrEqual(d.score! + 1e-9);
      expect((d.rejected ?? []).length).toBeLessThanOrEqual(3);
    }
    for (const st of steps) {
      if (st.command.type === 'act') expect(st.decision!.unit).toBe(st.command.unit);
    }
  });

  it('autoCommand with an explain sink returns the same command', () => {
    let got: AiDecision | undefined;
    expect(autoCommand(data, start, undefined, (d) => (got = d))).toEqual(autoCommand(data, start));
    expect(got).toBeDefined();
  });

  it('says why it stopped', () => {
    expect(traced(3).r.stopped).toBe('commandLimit');
    expect(traced(3).r.log).toHaveLength(3);
    expect(autoplay(data, start).stopped).toMatch(/outcome|turnLimit/);
  });
});
