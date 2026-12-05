/** Records one battle through the dev API (`POST record`) and keeps what it got, so stepping back to a battle is instant. */
import { useEffect, useState } from 'preact/hooks';
import type { BattleRecord, ExperimentResult } from '../../../../lab/balanceTypes';
import { api } from '../../data';

const records = new Map<string, BattleRecord>();
const keyOf = (exp: ExperimentResult, cell: string, seed: number): string => `${exp.spec.id}/${exp.finishedAt}/${cell}/${seed}`;

export type RecordLoad = { status: 'loading' } | { status: 'ready'; rec: BattleRecord } | { status: 'error'; message: string };

/** The record of (cell, seed) of an experiment. `retry` asks again after an error. */
export function useRecord(exp: ExperimentResult, cell: string, seed: number): { load: RecordLoad; retry: () => void } {
  const [load, setLoad] = useState<RecordLoad>(() => {
    const hit = records.get(keyOf(exp, cell, seed));
    return hit ? { status: 'ready', rec: hit } : { status: 'loading' };
  });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const k = keyOf(exp, cell, seed);
    const hit = records.get(k);
    if (hit) return void setLoad({ status: 'ready', rec: hit });
    let live = true;
    setLoad({ status: 'loading' });
    api
      .record(exp.spec.id, cell, seed)
      .then((rec) => {
        records.set(k, rec);
        if (live) setLoad({ status: 'ready', rec });
      })
      .catch((e: unknown) => {
        if (live) setLoad({ status: 'error', message: e instanceof Error ? e.message : String(e) });
      });
    return () => {
      live = false;
    };
  }, [exp.spec.id, exp.finishedAt, cell, seed, attempt]);
  return { load, retry: () => setAttempt((n) => n + 1) };
}
