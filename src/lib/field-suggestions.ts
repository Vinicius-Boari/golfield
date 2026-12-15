// Ready-made answers offered while filling an order field. Typing anything else
// is always allowed: these lists only suggest, they never restrict.

const FIXED_OPTIONS: Record<string, string[]> = {
  LIBERADO: ["SIM", "NÃO"],
  IMPRESSO: ["SIM", "NÃO"],
  OK: ["OK"],
};
/** Columns whose suggestions are the values already used in the open month. */
const VALUES_FROM_MONTH = new Set([
  "RSEPARACAO",
  "CONFERENCIA",
  "ENTREGADOR",
  "ENVIO",
  "TRANSPORTADORA",
  "CLIENTE",
]);
/** Date columns: today's date is one click away. */
const TODAY_COLUMNS = new Set(["ENTREGUE", "ENVIODOP", "DATASAIDA"]);
const NOT_A_NAME = new Set(["TRUE", "FALSE", "VERDADEIRO", "FALSO"]);
const MAX_OPTIONS = 300;

const todayInBrasilia = (now: Date) =>
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(now);

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

/** "R. SEPARAÇÃO (2)" -> "RSEPARACAO", so accents, dots and repeats don't matter. */
const columnKey = (header: string) =>
  plain(header.replace(/\s*\(\d+\)\s*$/, "")).replace(/[^A-Z0-9]/g, "");

/** Suggestions per column header; columns without suggestions are left out. */
export function fieldSuggestions(
  headers: string[],
  rows: Record<string, string>[],
  now = new Date(),
): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const header of headers) {
    const key = columnKey(header);
    const fixed = FIXED_OPTIONS[key];
    if (fixed) {
      result[header] = fixed;
      continue;
    }
    if (TODAY_COLUMNS.has(key)) {
      result[header] = [todayInBrasilia(now)];
      continue;
    }
    if (!VALUES_FROM_MONTH.has(key)) continue;
    const seen = new Map<string, string>();
    for (const row of rows) {
      const value = (row[header] ?? "").trim();
      if (!value || NOT_A_NAME.has(plain(value))) continue;
      if (!seen.has(plain(value))) seen.set(plain(value), value);
    }
    const values = [...seen.values()]
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .slice(0, MAX_OPTIONS);
    if (values.length > 0) result[header] = values;
  }
  return result;
}

/** Options that contain what was typed, ignoring case and accents. */
export function matchSuggestions(options: string[], typed: string): string[] {
  const needle = plain(typed.trim());
  if (!needle) return options;
  return options.filter((option) => plain(option).includes(needle));
}
