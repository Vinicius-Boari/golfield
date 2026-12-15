import { earlierMonthTitles } from "./field-suggestions";

const DEFAULT_TABS = ["ABRIL", "MAIO", "PEDIDOS DE MAIO"];
const normalizeTitle = (title: string) => title.toUpperCase().trim();

export function visibleTabTitles(extraTabs: string[], hiddenTabs: string[]) {
  const hidden = new Set(hiddenTabs.map(normalizeTitle));
  return [...new Set([...DEFAULT_TABS, ...extraTabs].map(normalizeTitle))]
    .filter((title) => !hidden.has(title));
}

export function removeDashboardTab(title: string, extraTabs: string[], hiddenTabs: string[]) {
  const normalized = normalizeTitle(title);
  return {
    extraTabs: extraTabs.filter((tab) => normalizeTitle(tab) !== normalized),
    hiddenTabs: [...new Set([...hiddenTabs.map(normalizeTitle), normalized])],
  };
}

export function restoreDashboardTab(title: string, extraTabs: string[], hiddenTabs: string[]) {
  const normalized = normalizeTitle(title);
  return {
    extraTabs: extraTabs.some((tab) => normalizeTitle(tab) === normalized)
      ? extraTabs
      : [...extraTabs, title],
    hiddenTabs: hiddenTabs.filter((tab) => normalizeTitle(tab) !== normalized),
  };
}

/**
 * Menu after the panel opens a new month by itself: only that month and the one
 * before it stay visible. The others are hidden, never deleted, and can be added back.
 */
export function tabsForNewMonth(newTitle: string, sheetTitles: string[], hiddenTabs: string[]) {
  const keep = [...earlierMonthTitles(newTitle, sheetTitles, 2), newTitle];
  const kept = new Set(keep.map(normalizeTitle));
  return {
    extraTabs: keep,
    hiddenTabs: [
      ...new Set([...hiddenTabs, ...DEFAULT_TABS, ...sheetTitles].map(normalizeTitle)),
    ].filter((title) => !kept.has(title)),
  };
}
