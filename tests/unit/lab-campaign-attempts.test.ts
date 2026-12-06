import { beforeAll, describe, expect, it } from 'vitest';
import { loadContentFromDisk } from '../../src/content/node';
import type { GameData } from '../../src/core';
import { armyName } from '../../src/devtools/lab/strings/shared';
import { armyLabel, attemptsOf, CAMPAIGN_ATTEMPTS, cellKeyInput, expandMatrix, parseExperiment, resolveExperiment, SpecError, withAttempts } from '../../src/lab/balanceSpec';
import type { CellSpec } from '../../src/lab/balanceTypes';
import { cellKeys, snapshotFile, snapshotSpecOf } from '../../tools/balance/run';

let data: GameData;
beforeAll(() => {
  data = loadContentFromDisk().data;
});

const cell = (attempts?: number): CellSpec => ({
  node: 'm1_4',
  difficulty: 'hard',
  player: { label: 'average', profile: 'average' },
  army: { kind: 'campaign', profile: 'average', ...(attempts !== undefined ? { attempts } : {}) },
});

describe('campaign army: tries per mission', () => {
  it('the default value is never part of a cell key, the snapshot spec or the label', () => {
    expect(CAMPAIGN_ATTEMPTS).toBe(4);
    expect(cellKeys(cell(4), 1, 10, 'c', 'e')).toEqual(cellKeys(cell(), 1, 10, 'c', 'e'));
    expect(cellKeyInput(cell(4))).toEqual(cellKeyInput(cell()));
    expect('attempts' in snapshotSpecOf(data, cell(4))!.spec).toBe(false);
    expect(armyLabel(cell(4).army, 'average')).toBe('campaign');
    expect(attemptsOf(cell().army)).toBe(4);
  });

  it('another value changes cell key, snapshot cache file and label', () => {
    expect(cellKeys(cell(12), 1, 10, 'c', 'e').key).not.toBe(cellKeys(cell(), 1, 10, 'c', 'e').key);
    expect(cellKeys(cell(12), 1, 10, 'c', 'e').key).not.toBe(cellKeys(cell(8), 1, 10, 'c', 'e').key);
    const a = snapshotSpecOf(data, cell())!;
    const b = snapshotSpecOf(data, cell(12))!;
    expect(b.spec.attempts).toBe(12);
    expect(snapshotFile(a.spec, a.overrides, 'story', 1, 'c', 'e')).not.toBe(snapshotFile(b.spec, b.overrides, 'story', 1, 'c', 'e'));
    expect(armyLabel(cell(12).army, 'average')).toBe('campaign(t12)');
    expect(armyLabel({ kind: 'campaign', profile: 'cautious', attempts: 12 }, 'average')).toBe('campaign:cautious(t12)');
  });

  it('a spec file may set it; a typo or an impossible value is rejected', () => {
    const doc = (attempts: unknown) => ({ id: 'x', title: 'x', seed: 1, runs: 2, matrix: { nodes: ['m1_1'], difficulties: ['hard'], players: ['average'], armies: [{ kind: 'campaign', profile: '$player', attempts }] } });
    const spec = resolveExperiment(parseExperiment(doc(12)));
    expect(spec.cells[0]!.army).toEqual({ kind: 'campaign', profile: 'average', attempts: 12 });
    expect(spec.cells[0]!.label).toBe('m1_1/hard/average/campaign(t12)');
    // an explicit default is dropped, so the experiment is the old one
    expect(resolveExperiment(parseExperiment(doc(4))).cells[0]!.army).toEqual({ kind: 'campaign', profile: 'average' });
    expect(() => parseExperiment(doc(0))).toThrow(/attempts/);
    expect(() => parseExperiment(doc(1.5))).toThrow(/attempts/);
  });

  it('--attempts sets it on campaign armies only, in the matrix and in explicit cells', () => {
    const input = parseExperiment({
      id: 'x', title: 'x', seed: 1, runs: 2,
      matrix: { nodes: ['m1_1'], difficulties: ['hard'], players: ['average'], armies: [{ kind: 'campaign', profile: '$player' }, { kind: 'fresh' }] },
      cells: [cell()],
    });
    const spec = resolveExperiment(withAttempts(input, 12));
    expect(spec.cells.map((c) => c.army)).toEqual([{ kind: 'campaign', profile: 'average', attempts: 12 }, { kind: 'fresh' }, { kind: 'campaign', profile: 'average', attempts: 12 }]);
    expect(resolveExperiment(withAttempts(input, 4)).cells.map((c) => c.army)).toEqual(resolveExperiment(input).cells.map((c) => c.army));
    expect(() => withAttempts(input, 0)).toThrow(SpecError);
    expect(expandMatrix(input.matrix!)[0]!.army).toEqual({ kind: 'campaign', profile: 'average' });
  });

  it('the Läufe view names the army in words', () => {
    expect(armyName('campaign(t12)')).toBe('Kampagnen-Armee, bis zu 12 Versuche je Mission');
    expect(armyName('campaign:cautious(t12)')).toBe('Kampagnen-Armee (cautious), bis zu 12 Versuche je Mission');
    expect(armyName('campaign')).toBe('Kampagnen-Armee');
  });
});
