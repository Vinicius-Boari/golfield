import { orderColumns } from "./dashboard-view";

export type DuplicateOrder = {
  /** Column whose value repeats: the order number or the NF. */
  column: string;
  value: string;
  /** Spreadsheet lines that already hold this value. */
  lines: string[];
  /** Customer of the first of those lines, when the month has that column. */
  client: string;
};

const key = (header: string) =>
  header
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s*\(\d+\)\s*$/, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
const same = (value: string) => value.trim().replace(/\s+/g, " ").toUpperCase();

/**
 * Order numbers and NFs typed in the form that another line of the month already has.
 * `exceptRowIndex` is the line being edited, which never counts against itself.
 */
export function findDuplicateOrders(
  headers: string[],
  rows: Record<string, string>[],
  values: Record<string, string>,
  exceptRowIndex?: string,
): DuplicateOrder[] {
  const columns = [...orderColumns(headers), ...headers.filter((header) => key(header) === "NF")];
  const clientColumn = headers.find((header) => key(header) === "CLIENTE");
  const found: DuplicateOrder[] = [];
  for (const column of new Set(columns)) {
    const typed = same(values[column] ?? "");
    // Only real numbers repeat: "SIM", "OK" or a blank NF are not identifiers.
    if (!/\d/.test(typed)) continue;
    const matches = rows.filter(
      (row) => row["__rowIndex"] !== exceptRowIndex && same(row[column] ?? "") === typed,
    );
    const first = matches[0];
    if (!first) continue;
    found.push({
      column,
      value: (values[column] ?? "").trim(),
      lines: matches.map((row) => row["__rowIndex"] ?? "").filter(Boolean),
      client: clientColumn ? (first[clientColumn] ?? "").trim() : "",
    });
  }
  return found;
}
