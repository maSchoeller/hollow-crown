/**
 * Balancing lab: the current content values the "Stellschrauben" view shows (`GET /__lab/api/content`). Reads the YAML files straight
 * (before any override), so the view shows what an override would change. Pure file reading; no request text reaches a path: the map
 * file is found by scanning `content/acts/<act>/maps/`, and `mapId` comes from the content's own node list.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import type { ContentUnit, ContentView, ContentWave } from '../../../src/lab/balanceApi';

const isObj = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === 'object' && !Array.isArray(x);

const unitOf = (raw: unknown, path: string): ContentUnit | undefined => {
  if (!isObj(raw)) return undefined;
  const diff = Array.isArray(raw.difficulty) ? raw.difficulty.map(String) : undefined;
  return {
    ...(typeof raw.id === 'string' ? { id: raw.id } : {}),
    path,
    classId: String(raw.class ?? '?'),
    level: typeof raw.level === 'number' ? raw.level : 0,
    ...(diff ? { difficulty: diff } : {}),
    ...(raw.boss === true ? { boss: true } : {}),
    raw,
  };
};

export function readBalanceView(root: string): ContentView['balance'] {
  const doc = parse(readFileSync(join(root, 'content', 'core', 'balance.yaml'), 'utf8')) as Record<string, unknown>;
  const sim = isObj(doc.simulation) ? doc.simulation : {};
  return {
    difficulty: (isObj(doc.difficulty) ? doc.difficulty : {}) as Record<string, Record<string, unknown>>,
    experience: (isObj(doc.experience) ? doc.experience : {}) as Record<string, unknown>,
    levelCurve: Array.isArray(doc.levelCurve) ? (doc.levelCurve as number[]) : [],
    levels: (isObj(doc.levels) ? doc.levels : {}) as Record<string, unknown>,
    armySize: typeof sim.armySize === 'number' ? sim.armySize : 6,
  };
}

/** The map file of a map id: `content/acts/<act>/maps/<id>.yaml` for any act (scanned, never built from request text). */
export function readMapView(root: string, node: string, mapId: string): NonNullable<ContentView['map']> | undefined {
  const acts = join(root, 'content', 'acts');
  if (!existsSync(acts)) return undefined;
  for (const act of readdirSync(acts)) {
    const dir = join(acts, act, 'maps');
    if (!existsSync(dir)) continue;
    const file = readdirSync(dir).find((f) => f.endsWith('.yaml') && f.replace(/\.yaml$/, '') === mapId);
    if (!file) continue;
    const doc = parse(readFileSync(join(dir, file), 'utf8')) as Record<string, unknown>;
    const units = (Array.isArray(doc.units) ? doc.units : []).flatMap((u) => {
      const id = isObj(u) && typeof u.id === 'string' ? u.id : '';
      const v = id ? unitOf(u, `units[id=${id}]`) : undefined;
      return v && isObj(u) && u.team === 'enemy' ? [v] : [];
    });
    const reinforcements = (Array.isArray(doc.reinforcements) ? doc.reinforcements : []).flatMap((w, index): ContentWave[] => {
      if (!isObj(w)) return [];
      const us = (Array.isArray(w.units) ? w.units : []).flatMap((u, i) => {
        const v = unitOf(u, `reinforcements[${index}].units[${i}]`);
        return v ? [v] : [];
      });
      return [{ index, ...(typeof w.turn === 'number' ? { turn: w.turn } : {}), units: us }];
    });
    const slots = isObj(doc.deploy) && Array.isArray(doc.deploy.slots) ? (doc.deploy.slots as Array<[number, number]>) : undefined;
    return { node, ...(slots ? { deploySlots: slots } : {}), file: `acts/${act}/maps/${file.replace(/\.yaml$/, '')}`, units, reinforcements };
  }
  return undefined;
}
