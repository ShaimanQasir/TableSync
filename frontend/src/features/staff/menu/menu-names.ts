/** One language the restaurant writes its menu in. The first in a list is the main one. */
export interface MenuLanguage {
  code: string;
  label: string;
  rtl: boolean;
}

/** The name in the restaurant's main language, or whichever language there is. */
export function localName(translations: { locale?: string; localeCode?: string; name: string }[], mainLocale: string): string {
  return (translations.find((t) => (t.locale ?? t.localeCode) === mainLocale) ?? translations[0])?.name ?? 'Unnamed';
}

/** Applies the edited names to the saved ones. Languages that were not edited are kept; an emptied one is removed. */
export function mergeNames(saved: { locale: string; name: string }[], edits: Record<string, string>): { locale: string; name: string }[] {
  const names = new Map(saved.map((t) => [t.locale, t.name]));
  for (const [locale, name] of Object.entries(edits)) {
    if (name.trim()) names.set(locale, name.trim());
    else names.delete(locale);
  }
  return [...names].map(([locale, name]) => ({ locale, name }));
}

/** The position that puts a new item after everything already in the list. */
export const nextSortOrder = (items: { sortOrder: number }[]): number => Math.max(-1, ...items.map((i) => i.sortOrder)) + 1;

/** Moves one item up (-1) or down (+1) in a list of ids. */
export function moveId(ids: string[], id: string, step: -1 | 1): string[] {
  const from = ids.indexOf(id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
