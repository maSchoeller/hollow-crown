import { describe, expect, it } from 'vitest';
import { isLoopbackAddress, JobQueue } from '../../tools/balance/api';
import { normalizeExperiment, OldFormatError } from '../../src/devtools/lab/normalize';
import { armyName, defeatReasonText, sideName } from '../../src/devtools/lab/text';
import { currentValue, handEditWithOld } from '../../src/devtools/lab/views/abCurrent';
import type { CellResult, ExperimentResult } from '../../src/lab/balanceTypes';

const v = (status: CellResult['verdict']['status'], flags: string[]): CellResult['verdict'] => ({ corridor: { downsChecked: false }, status, flags });

describe('old experiment files', () => {
  const old = { spec: {}, cells: [{ key: 'a', spec: { node: 'm1_1', difficulty: 'normal', player: { label: 'standard', profile: 'standard' }, army: { kind: 'campaign', profile: 'standard' } }, stats: {}, verdict: v('ok', []) }] } as unknown as ExperimentResult;

  it('fills missing axes from the spec', () => {
    const n = normalizeExperiment(old);
    expect(n.cells[0]!.axes).toMatchObject({ node: 'm1_1', difficulty: 'normal', player: 'standard', army: 'campaign' });
  });

  it('refuses a cell without spec', () => {
    expect(() => normalizeExperiment({ cells: [{ key: 'x' }] } as unknown as ExperimentResult)).toThrow(OldFormatError);
    expect(() => normalizeExperiment({} as unknown as ExperimentResult)).toThrow(/Altes Datenformat/);
  });
});

describe('German words', () => {
  it('maps the engine defeat reasons', () => {
    expect(defeatReasonText('turns')).toBe('Rundengrenze erreicht');
    expect(defeatReasonText('company')).toBe('ganze Truppe gefallen');
    expect(defeatReasonText('avatar')).toBe('Rhen gefallen (muss überleben)');
    expect(defeatReasonText('h1', () => 'Hauptmann')).toBe('Hauptmann gefallen (muss überleben)');
  });

  it('translates army kinds and side objectives', () => {
    expect(armyName('campaign')).toBe('Kampagnen-Armee');
    expect(armyName('campaign:novice')).toBe('Kampagnen-Armee (novice)');
    expect(armyName('E+1')).toBe('E+1');
    expect(sideName('s_ysolde')).toBe('ysolde');
    expect(sideName('s_villages')).toBe('Dörfer besucht');
  });
});

describe('A/B copy lines show the old value', () => {
  const balance = { difficulty: { normal: { enemyLevelBonus: [1, 3] } }, experience: {}, levelCurve: [10, 20], levels: {}, armySize: 6 };
  it('reads the current value of a balance path', () => {
    expect(currentValue('difficulty.normal.enemyLevelBonus=[0,3]', balance)).toEqual([1, 3]);
    expect(currentValue('levelCurve[1]=5', balance)).toBe(20);
    expect(currentValue('simulation.armySize=4', balance)).toBe(6);
    expect(currentValue('acts/act1/maps/m1_1#units[id=h1].level=3', balance)).toBeUndefined();
  });
  it('renders "bisher → neu"', () => {
    expect(handEditWithOld('difficulty.normal.enemyLevelBonus=[0,3]', balance)).toBe('content/core/balance.yaml: difficulty.normal.enemyLevelBonus: bisher [1,3] → neu [0,3]');
    expect(handEditWithOld('difficulty.normal.enemyLevelBonus=[0,3]', undefined)).toContain('= [0,3]');
  });
});

describe('API hardening', () => {
  it('accepts loopback peers only', () => {
    expect(isLoopbackAddress('127.0.0.1')).toBe(true);
    expect(isLoopbackAddress('::1')).toBe(true);
    expect(isLoopbackAddress('::ffff:127.0.0.1')).toBe(true);
    expect(isLoopbackAddress('192.168.1.20')).toBe(false);
    expect(isLoopbackAddress(undefined)).toBe(false);
  });

  it('gives each queue its own id prefix', () => {
    const start = () => ({ onLine() {}, onExit() {}, kill() {} }) as never;
    const a = new JobQueue({ limit: 0, start, prefix: 'r' });
    const b = new JobQueue({ limit: 0, start, prefix: 'q' });
    expect(a.enqueue('run', 'x', []).id).toBe('r1');
    expect(b.enqueue('meta', 'y', []).id).toBe('q1');
  });
});
