/** Presentation only: never use this order to assemble spreadsheet writes. */
export function dashboardColumnOrder(sheetTitle: string, headers: string[]) {
  const ordered = [...headers];
  if (sheetTitle.trim().toUpperCase() !== "DEZEMBRO") return ordered;
  const volume = ordered.findIndex((h) => /^VOLUMES?$/.test(h.trim().toUpperCase()));
  const delivered = ordered.findIndex((h) => h.trim().toUpperCase() === "ENTREGUE");
  const volumeHeader = ordered[volume];
  const deliveredHeader = ordered[delivered];
  if (volumeHeader !== undefined && deliveredHeader !== undefined) {
    ordered[volume] = deliveredHeader;
    ordered[delivered] = volumeHeader;
  }
  return ordered;
}