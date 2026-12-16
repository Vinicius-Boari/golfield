import { z } from "zod";
import { classifyColumns, parseDate, toNumber } from "./dashboard-utils";

export const dashboardViewSchema = z.object({
  sheetTitle: z.string().max(200).nullable().default(null),
  search: z.string().max(500).default(""),
  filters: z.record(z.string().max(500)).default({}),
  dateFromEntrada: z.string().default(""),
  dateToEntrada: z.string().default(""),
  dateFromSaida: z.string().default(""),
  dateToSaida: z.string().default(""),
  sortKey: z.string().nullable().default(null),
  sortDir: z.enum(["asc", "desc"]).default("asc"),
  showOnlyEnvio: z.boolean().default(false),
  page: z.number().int().min(1).default(1),
});
export type DashboardView = z.infer<typeof dashboardViewSchema>;
export function orderColumns(headers: string[]) {
  const explicit = headers.find((header) => header.trim().toUpperCase() === "PEDIDO");
  return [explicit ?? headers[0]].filter((header): header is string => Boolean(header));
}

export function validOrderRows(headers: string[], rows: Record<string, string>[]) {
  const columns = orderColumns(headers);
  return rows.filter((row) => columns.some((column) => /\d/.test((row[column] ?? "").trim())));
}
/** True when a filled form would be saved but never listed: its order column has no number. */
export function orderHiddenWithoutNumber(headers: string[], values: Record<string, string>) {
  const filled = headers.some((header) => (values[header] ?? "").trim() !== "");
  return filled && validOrderRows(headers, [values]).length === 0;
}
export function filterDashboardRows(
  headers: string[],
  rows: Record<string, string>[],
  view: DashboardView,
) {
  let result = validOrderRows(headers, rows);
  const search = view.search.trim().toLocaleLowerCase("pt-BR");
  if (search)
    result = result.filter((row) =>
      headers.some((column) =>
        (row[column] ?? "").toLocaleLowerCase("pt-BR").includes(search),
      ),
    );
  for (const [column, value] of Object.entries(view.filters)) {
    if (!value || value === "__all__") continue;
    result = result.filter((row) =>
      value === "__has_nf__"
        ? (row[column] ?? "").trim() !== ""
        : value === "__no_nf__"
          ? (row[column] ?? "").trim() === ""
          : (row[column] ?? "").trim() === value,
    );
  }
  for (const [name, fromText, toText] of [
    ["ENVIO DO P", view.dateFromEntrada, view.dateToEntrada],
    ["DATA SAIDA", view.dateFromSaida, view.dateToSaida],
  ]) {
    if (!fromText && !toText) continue;
    const header = headers.find((h) => h.toUpperCase().trim() === name);
    if (!header) continue;
    const from = fromText ? new Date(fromText) : null;
    const to = toText ? new Date(toText) : null;
    result = result.filter((row) => {
      const date = parseDate(row[header] ?? "");
      return date !== null && (!from || date >= from) && (!to || date <= to);
    });
  }
  if (view.showOnlyEnvio) {
    const header = headers.find((h) => /envio|despacho/i.test(h));
    if (header) result = result.filter((row) => (row[header] ?? "").trim() !== "");
  }
  if (view.sortKey) {
    const key = view.sortKey;
    const cols = classifyColumns(headers, rows);
    result = [...result].sort((a, b) => {
      const av = a[key] ?? "";
      const bv = b[key] ?? "";
      const comparison = cols.numericCols.includes(key)
        ? toNumber(av) - toNumber(bv)
        : cols.dateCols.includes(key)
          ? (parseDate(av)?.getTime() ?? 0) - (parseDate(bv)?.getTime() ?? 0)
          : av.localeCompare(bv);
      return view.sortDir === "asc" ? comparison : -comparison;
    });
  }
  return result;
}

/** A delivery cell counts as done when it holds anything but a "no": December keeps the delivery date there. */
export function isDelivered(value: string | undefined) {
  const token = (value ?? "").trim().toUpperCase();
  return token !== "" && !["FALSE", "FALSO", "NÃO", "NAO", "NO", "-"].includes(token);
}
/** The column that records the delivery: ENTREGUE, or OK in the months that never had it. */
export function deliveredColumn(headers: string[]) {
  return (
    headers.find((h) => h.toUpperCase().trim() === "ENTREGUE") ??
    headers.find((h) => h.toUpperCase().trim() === "OK")
  );
}
export function dashboardMetrics(headers: string[], rows: Record<string, string>[]) {
  rows = validOrderRows(headers, rows);
  const cols = classifyColumns(headers, rows);
  const statusCol =
    headers.find((h) => /status|ok|liberad|conferenc/i.test(h)) ?? cols.categoricalCols[0];
  const deliveredCol = deliveredColumn(headers);
  const liberado = rows.filter((r) =>
    ["TRUE", "VERDADEIRO", "OK", "SIM"].includes((r[statusCol ?? ""] ?? "").toUpperCase().trim()),
  ).length;
  return {
    total: rows.length,
    liberado,
    naoLiberado: rows.length - liberado,
    entregue: deliveredCol ? rows.filter((r) => isDelivered(r[deliveredCol])).length : 0,
  };
}
