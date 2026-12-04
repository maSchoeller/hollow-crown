/** Number formatting of the lab: German decimals, every number with its unit. */
const de = (d: number) => new Intl.NumberFormat('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
const cache = new Map<number, Intl.NumberFormat>();
export function num(x: number, digits = 1): string {
  let f = cache.get(digits);
  if (!f) cache.set(digits, (f = de(digits)));
  return f.format(x);
}
/** 0.874 → "87 %" */
export const pct = (x: number): string => `${Math.round(x * 100)} %`;
/** [0.62, 0.9] → "62–90 %" */
export const pctRange = (lo: number, hi: number): string => `${Math.round(lo * 100)}–${Math.round(hi * 100)} %`;
/** downs per run: "0,8 je Lauf" */
export const downs = (x: number): string => `${num(x, 1)} je Lauf`;
export const dateTime = (iso: string): string => new Date(iso).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/** Corridor of a verdict as text: "75–100 %" or "≥ 95 %" */
export function corridorWin(c: { winMin?: number; winMax?: number }): string {
  if (c.winMin !== undefined && c.winMax !== undefined) return pctRange(c.winMin, c.winMax);
  if (c.winMin !== undefined) return `ab ${pct(c.winMin)}`;
  if (c.winMax !== undefined) return `bis ${pct(c.winMax)}`;
  return 'kein Ziel';
}
export function corridorDowns(c: { downsMin?: number; downsMax?: number }): string {
  if (c.downsMin !== undefined && c.downsMax !== undefined) return `${num(c.downsMin)}–${num(c.downsMax)} je Lauf`;
  if (c.downsMin !== undefined) return `ab ${num(c.downsMin)} je Lauf`;
  if (c.downsMax !== undefined) return `bis ${num(c.downsMax)} je Lauf`;
  return 'kein Ziel';
}
