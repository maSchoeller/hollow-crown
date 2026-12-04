import type { Element, Pos, Stats, StatusId, Team } from './defs';
import type { Epithet, ItemInstance } from './state';

/** Events produced by the core. The renderer plays them as animations; the UI reads the new state. */
export type GameEvent =
  | { t: 'moved'; unit: string; path: Pos[] }
  /** Hinterhalt (story 2.6): `unit` was stopped on `at` by the foe `by`, which it had not seen; its turn is over */
  | { t: 'ambush'; unit: string; by: string; at: Pos }
  | { t: 'combat'; attacker: string; defender: string; weapon?: string }
  | {
      t: 'strike';
      attacker: string;
      defender: string;
      hit: boolean;
      crit: boolean;
      dmg: number;
      hpAfter: number;
      element?: Element;
      tandem?: boolean;
      guarded?: string;
      skill?: string;
      ranged: boolean;
      magic: boolean;
    }
  | { t: 'combatEnd'; attacker: string; defender: string }
  | { t: 'status'; unit: string; status: StatusId; on: boolean }
  | { t: 'knockback'; unit: string; from: Pos; to: Pos; blocked: boolean }
  | { t: 'terrain'; at: Pos; terrain: string; cause: 'ignite' | 'spread' | 'burnout' | 'extinguish' | 'rockwall' | 'raze' | 'event'; level?: number }
  | { t: 'damage'; unit: string; amount: number; hpAfter: number; cause: 'burn' | 'fire' | 'item' | 'trap' }
  /** story 10.5: a trapper laid a trap (`trap` = its id) */
  | { t: 'trapSet'; unit: string; trap: string; at: Pos }
  /** a trap left the board: taken back by its owner, or the oldest one that gave way to a new one */
  | { t: 'trapRemoved'; trap: string; at: Pos; unit: string }
  /** a foe walked into a trap: its move ended there, `damage` follows as a `damage` event, then the status */
  | { t: 'trapTriggered'; trap: string; unit: string; damage: number; at: Pos }
  | { t: 'heal'; unit: string; amount: number; hpAfter: number; by?: string; cause: 'staff' | 'item' | 'terrain' | 'skill' }
  | { t: 'downed'; unit: string }
  /** a lord (`mustSurvive`) took a lethal hit and stays at 1 HP; once per battle, the next lethal hit loses */
  | { t: 'lastStand'; unit: string }
  /** a downed unit bleeds one more own phase; `turns` of `max`, at `max` it dies (a `died` event follows) */
  | { t: 'bleed'; unit: string; turns: number; max: number }
  | { t: 'died'; unit: string }
  /** a lieutenant at 0 HP leaves the map instead of dying (story 3.2); `by`: the unit that drove him off, absent for burn or fire */
  | { t: 'fled'; unit: string; by?: string }
  | { t: 'retreated'; unit: string }
  | { t: 'rescued'; unit: string; by: string }
  | { t: 'escaped'; unit: string }
  /** a weapon of the company felled a foe (story 16.5); `epithet` only in the event that earns it */
  | { t: 'chronicle'; unit: string; uid: string; kills: number; epithet?: Epithet }
  | { t: 'exp'; unit: string; amount: number; before: number; after: number; capped?: true }
  | { t: 'levelUp'; unit: string; level: number; gains: Partial<Stats> }
  | { t: 'mastered'; unit: string; skill: string }
  | { t: 'loot'; unit: string; item: ItemInstance; toConvoy: boolean }
  | { t: 'lootDropped'; at: Pos; item: ItemInstance }
  | { t: 'gold'; amount: number }
  | { t: 'material'; id: string; amount: number }
  | { t: 'visited'; unit: string; object: string }
  | { t: 'opened'; unit: string; object: string }
  /** Stehlen (story 2.6): `unit` took `item` from the bag of `target`; a `loot` event follows (bag or convoy) */
  | { t: 'stolen'; unit: string; target: string; item: ItemInstance }
  | { t: 'razed'; unit: string; object: string }
  | { t: 'recruited'; unit: string; by?: string }
  | { t: 'dialogue'; id: string }
  | { t: 'quote'; unit: string; id: string }
  /**
   * `at`: only set by the fog filter (`filterEvents`, story 2.6) for a foe that comes out of the fog: it appears on that tile.
   * `hp`: its HP when it appears. The board shows the unit with these, not with the HP of the state after the command, which
   * already holds the blows it takes later in the same command (fix HP timing: the bar showed the counter while it walked).
   */
  | { t: 'spawned'; unit: string; reinforcement: boolean; at?: Pos; hp?: number }
  | { t: 'phase'; phase: Team; turn: number }
  | { t: 'exhausted'; unit: string }
  | { t: 'refreshed'; unit: string; by: string }
  | { t: 'rally'; unit: string; affected: string[] }
  /** a class action of story 2.3 was used (`target` = the rescued or cheered unit, or the aimed-at foe) */
  | { t: 'classAction'; unit: string; action: 'aim' | 'farRescue' | 'cheer'; target: string }
  /** Wirken (story 2.5) on a tile; the effects follow as `terrain` and `status` events */
  | { t: 'classAction'; unit: string; action: 'cast'; at: Pos; element: Element }
  | { t: 'support'; a: string; b: string; points: number }
  | { t: 'itemUsed'; unit: string; item: string; target?: string }
  | { t: 'equipped'; unit: string; item: string }
  | { t: 'seized'; unit: string }
  | { t: 'objective'; id: string; done: boolean }
  /** story 11.8: the victory goal changed to its phase `phase` (1 = the `then` of a `survive` goal) */
  | { t: 'objectiveChanged'; phase: number }
  | { t: 'battleEnd'; outcome: 'victory' | 'defeat'; reason?: string }
  | { t: 'aiTurn'; unit: string }
  | { t: 'promoted'; unit: string; classId: string };
