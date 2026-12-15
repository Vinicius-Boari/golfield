// Decides which month tab the panel opens by itself on day 1 (Brasília time).

const MONTHS = [
  "JANEIRO",
  "FEVEREIRO",
  "MARÇO",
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

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
const words = (title: string) => plain(title).split(/[^A-Z0-9]+/).filter(Boolean);

export type AutoMonthPlan = {
  /** "2027-01": one automatic creation per period. */
  period: string;
  /** Day of the month in Brasília; the automatic creation runs only on day 1. */
  day: number;
  /** Title to create, or null when a tab for this month and year already exists. */
  title: string | null;
  /** Tabs named after this month without a year: an empty one is this month, prepared by hand. */
  sameNameTabs: string[];
};

export function planAutoMonth(now: Date, titles: string[]): AutoMonthPlan {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  const year = part("year");
  const month = Number(part("month"));
  const name = MONTHS[month - 1] ?? "";
  const period = `${year}-${part("month")}`;
  const named = titles.filter((title) => words(title).includes(plain(name)));
  const base = { period, day: Number(part("day")) };
  if (named.some((title) => words(title).includes(year))) {
    return { ...base, title: null, sameNameTabs: [] };
  }
  const sameNameTabs = named.filter((title) => !words(title).some((word) => /^\d{4}$/.test(word)));
  // A tab with this name from an earlier year keeps its orders: the new one carries the year.
  return { ...base, title: sameNameTabs.length > 0 ? `${name} ${year}` : name, sameNameTabs };
}

/**
 * The tab of the most recent month up to `now` (Brasília): the automatic reports always read it.
 * A tab without a year is skipped when the month before it sits later in the spreadsheet,
 * because that makes it last year's tab with the same name.
 */
export function latestMonthTitle(now: Date, titles: string[]): string | null {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => Number(parts.find((item) => item.type === type)?.value ?? "0");
  const year = part("year");
  const month = part("month") - 1;
  const yearOf = (title: string) => words(title).find((word) => /^\d{4}$/.test(word));
  for (let back = 0; back < 12; back++) {
    const index = (((month - back) % 12) + 12) % 12;
    const name = plain(MONTHS[index] ?? "");
    const before = plain(MONTHS[(index + 11) % 12] ?? "");
    const wantedYear = String(month - back < 0 ? year - 1 : year);
    const named = titles.filter((title) => words(title).includes(name));
    const dated = named.find((title) => yearOf(title) === wantedYear);
    if (dated) return dated;
    const open = named
      .filter((title) => !yearOf(title))
      .reverse()
      .find(
        (title) =>
          !titles.slice(titles.indexOf(title) + 1).some((other) => words(other).includes(before)),
      );
    if (open) return open;
  }
  return null;
}
