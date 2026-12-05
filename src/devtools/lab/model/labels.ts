/** Names of missions and players from the lab's meta (mission titles are the game's `node.<id>.title`). Pure. */
import type { LabMeta } from '../../../lab/balanceApi';

export const missionName = (meta: LabMeta | undefined, id: string): string => meta?.nodes.find((n) => n.id === id)?.name ?? id;
export const playerName = (meta: LabMeta | undefined, id: string): string => meta?.profiles.find((p) => p.id === id)?.label ?? id;
