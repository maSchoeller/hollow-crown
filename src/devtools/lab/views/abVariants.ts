/** Variants the builder started in this browser (id, baseline, time), kept in localStorage so the A/B tab can list them. */
const VARIANTS = 'lab.variants';
export interface StoredVariant {
  id: string;
  base: string;
  at: string;
}
export const loadVariants = (): StoredVariant[] => {
  try {
    return JSON.parse(localStorage.getItem(VARIANTS) ?? '[]') as StoredVariant[];
  } catch {
    return [];
  }
};
export const saveVariant = (v: StoredVariant) => localStorage.setItem(VARIANTS, JSON.stringify([v, ...loadVariants().filter((x) => x.id !== v.id)].slice(0, 20)));

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\w.-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
