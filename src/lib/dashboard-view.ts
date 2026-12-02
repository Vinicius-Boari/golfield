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
  return headers.filter((header) =>
    ["col 1", "pedido", "pedidos", "nº pedido", "nº do pedido", "numero do pedido"].includes(
      header.toLocaleLowerCase("pt-BR").trim(),
    ),
  );
}

export function validOrderRows(headers: string[], rows: Record<string, string>[]) {
  const columns = orderColumns(headers);
  return rows.filter((row) => columns.some((column) => /\d/.test((row[column] ?? "").trim())));
}
export function filterDashboardRows(
  headers: string[],
  rows: Record<string, string>[],
  view: DashboardView,
) {
  let result = validOrderRows(headers, rows);
  if (view.search.trim())
    result = result.filter((row) =>
      Object.values(row).some((v) => v.toLowerCase().includes(view.search.toLowerCase())),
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

export function dashboardMetrics(headers: string[], rows: Record<string, string>[]) {
  rows = validOrderRows(headers, rows);
  const cols = classifyColumns(headers, rows);
  const statusCol =
    headers.find((h) => /status|ok|liberad|conferenc/i.test(h)) ?? cols.categoricalCols[0];
  const okCol = headers.find((h) => h.toUpperCase().trim() === "OK");
  const liberado = rows.filter((r) =>
    ["TRUE", "VERDADEIRO", "OK", "SIM"].includes((r[statusCol ?? ""] ?? "").toUpperCase().trim()),
  ).length;
  return {
    total: rows.length,
    liberado,
    naoLiberado: rows.length - liberado,
    entregue: okCol ? rows.filter((r) => (r[okCol] ?? "").toUpperCase().trim() === "OK").length : 0,
  };
}
