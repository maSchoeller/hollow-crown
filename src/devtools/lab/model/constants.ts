/** Tool behaviour of the lab, named in one place (target bands come from the experiment's verdict data, not from here). */

/** How many findings the Lage view shows at most. */
export const MAX_FINDINGS = 4;
/** Off-target cells of one difficulty and direction are folded into one finding when there are MORE than three. */
export const GROUP_MIN_CELLS = 4;
/** A cell whose win rate fits still counts as heavy attrition when this many player units really die per battle on average. */
export const ATTRITION_DEATHS_PER_RUN = 1;
/** Attrition becomes a finding of its own when at least this many cells of the reference player carry the marker. */
export const ATTRITION_CAMPAIGN_MIN_CELLS = 3;
/** Float slack when a win rate is compared with a band bound (34/40 against 0.85). */
export const BAND_EPSILON = 1e-9;
/** The verdict flag the engine sets when too few runs reached the mission (survivor bias). */
export const FLAG_ARRIVAL_LOW = 'arrival:low';

/** Ranking of findings: higher first. Within a kind the gap to the band adds up to `SEVERITY_SPREAD`, a group adds the maximum. */
export const SEVERITY = { tooHard: 100, stale: 90, tooEasy: 80, attrition: 70, uncertain: 50, hardlyReached: 40 } as const;
export const SEVERITY_SPREAD = 9;
export const SEVERITY_GROUP_BONUS = 9.5;

/** Runs per cell of the level-curve measurement the Ursache view starts. */
export const LEVEL_SWEEP_RUNS = 16;

/** Key of the experiment the lab opens when nothing else is chosen. */
export const DEFAULT_RUN_ID = 'overview';
