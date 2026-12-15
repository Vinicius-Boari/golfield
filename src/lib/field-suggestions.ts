import { displayBooleanValue } from "./boolean-labels";

// Ready-made answers offered while filling an order field. Typing anything else
// is always allowed: these lists only suggest, they never restrict.

const FIXED_OPTIONS: Record<string, string[]> = {
  LIBERADO: ["SIM", "NÃO"],
  IMPRESSO: ["SIM", "NÃO"],
  OK: ["OK"],
};
/** Columns the owner asked to keep as plain typing, with no list. */
const NO_SUGGESTIONS = new Set(["PEDIDO", "EPEDIDO", "NF", "ENVIODOP", "ENTREGUE"]);
/** Date columns: today's date is one click away. */
const TODAY_COLUMNS = new Set(["DATASAIDA"]);
/** How many months feed the lists: the open month plus the ones just before it. */
export const SUGGESTION_MONTHS = 2;
const MONTH_NAMES = [
  "JANEIRO",
  "FEVEREIRO",
  "MARCO",
  "ABRIL",
  "MAIO",
  "JUNHO",
  "JULHO",
  "AGOSTO",
  "SETEMBRO",
  "OUTUBRO",
  "NOVEMBRO",
  "DEZEMBRO",
];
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

export type SuggestionSource = { headers: string[]; rows: Record<string, string>[] };

const words = (title: string) => plain(title).split(/[^A-Z0-9]+/).filter(Boolean);
const monthIndex = (title: string) =>
  MONTH_NAMES.findIndex((name) => words(title).includes(name));

/**
 * Titles of the months just before `title` that also feed its lists, nearest first.
 * Tabs without a month name fall back to the tabs right before them in the spreadsheet.
 */
export function earlierMonthTitles(
  title: string,
  titles: string[],
  months = SUGGESTION_MONTHS,
): string[] {
  const others = titles.filter((other) => other !== title);
  const current = monthIndex(title);
  if (current < 0) {
    const position = titles.indexOf(title);
    return position < 0
      ? []
      : titles.slice(Math.max(0, position - (months - 1)), position).reverse();
  }
  const year = Number(words(title).find((word) => /^\d{4}$/.test(word)));
  const found: string[] = [];
  for (let back = 1; back < months; back++) {
    const target = MONTH_NAMES[(((current - back) % 12) + 12) % 12];
    if (!target) continue;
    const wantedYear = year ? String(current - back < 0 ? year - 1 : year) : "";
    const candidates = others.filter((other) => words(other).includes(target));
    const match =
      (wantedYear && candidates.find((other) => words(other).includes(wantedYear))) ||
      candidates.find((other) => plain(other.trim()) === target) ||
      candidates[0];
    if (match && !found.includes(match)) found.push(match);
  }
  return found;
}

/**
 * Suggestions per column header; columns without suggestions are left out.
 * `earlier` holds the months just before the open one, so a name used recently
 * is still offered in a month that has few or no orders yet.
 */
export function fieldSuggestions(
  headers: string[],
  rows: Record<string, string>[],
  now = new Date(),
  earlier: SuggestionSource[] = [],
): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  const sources: SuggestionSource[] = [{ headers, rows }, ...earlier];
  for (const header of headers) {
    const key = columnKey(header);
    if (NO_SUGGESTIONS.has(key)) continue;
    const fixed = FIXED_OPTIONS[key];
    if (fixed) {
      result[header] = fixed;
      continue;
    }
    if (TODAY_COLUMNS.has(key)) {
      result[header] = [todayInBrasilia(now)];
      continue;
    }
    const seen = new Map<string, string>();
    for (const source of sources) {
      // The same column can be spelled differently in another month.
      const column = source.headers.find((other) => columnKey(other) === key);
      if (!column) continue;
      for (const row of source.rows) {
        const value = displayBooleanValue((row[column] ?? "").trim());
        if (value && !seen.has(plain(value))) seen.set(plain(value), value);
      }
    }
    const values = [...seen.values()]
      .sort((a, b) => a.localeCompare(b, "pt-BR", { numeric: true }))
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
