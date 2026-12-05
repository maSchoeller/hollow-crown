/** The value an override line replaces, read from the content the builder already loaded (`/__lab/api/content`). Pure. */
import type { ContentView } from '../../../lab/balanceApi';
import { parseOverride, parsePath } from '../../../lab/balanceOverrides';
import { handEdit } from './versuchKnobs';

type Balance = ContentView['balance'];

/** The current value of `path` in `core/balance` as far as the content view carries it; undefined when unknown (other files, units, maps). */
export function currentValue(line: string, balance: Balance | undefined): unknown {
  if (!balance) return undefined;
  let o;
  try {
    o = parseOverride(line);
  } catch {
    return undefined;
  }
  if (o.file.replace(/\.ya?ml$/, '') !== 'core/balance') return undefined;
  if (o.path === 'simulation.armySize') return balance.armySize;
  let cur: unknown = balance;
  try {
    for (const step of parsePath(o.path)) {
      if ('key' in step) cur = (cur as Record<string, unknown> | undefined)?.[step.key];
      else if ('index' in step) cur = (cur as unknown[] | undefined)?.[step.index];
      else return undefined;
      if (cur === undefined) return undefined;
    }
  } catch {
    return undefined;
  }
  return cur;
}

/** `content/core/balance.yaml: difficulty.normal.enemyLevelBonus: bisher [1,3] → neu [0,3]`; other operations keep their form and add "(bisher X)". */
export function handEditWithOld(line: string, balance: Balance | undefined): string {
  const old = currentValue(line, balance);
  if (old === undefined) return handEdit(line);
  const o = parseOverride(line);
  const file = `content/${o.file.replace(/\.ya?ml$/, '')}.yaml`;
  if (o.op === 'set') return `${file}: ${o.path}: bisher ${JSON.stringify(old)} → neu ${JSON.stringify(o.value)}`;
  return `${handEdit(line)} (bisher ${JSON.stringify(old)})`;
}
