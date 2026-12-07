const normalizeTitle = (title: string) => title.toUpperCase().trim();

export function visibleTabTitles(extraTabs: string[], hiddenTabs: string[]) {
  const hidden = new Set(hiddenTabs.map(normalizeTitle));
  return [...new Set(["ABRIL", "MAIO", "PEDIDOS DE MAIO", ...extraTabs].map(normalizeTitle))]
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