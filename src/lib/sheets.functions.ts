import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireDashboardAuth } from "./dashboard-auth";
import { monthSchema } from "./sheet-month";

// Every spreadsheet read and write checks the dashboard session on the server:
// the login screen alone does not protect these endpoints.

export type SheetMeta = { id: number; title: string; rowCount: number };

export type SheetRow = Record<string, string> & { __rowIndex: string };
export type SheetData = {
  title: string;
  /** All existing columns, in their real spreadsheet order. */
  headers: string[];
  /** Every physical column, in its real spreadsheet order, used for safe writes. */
  sourceHeaders: string[];
  rows: SheetRow[];
};

export const listSheets = createServerFn({ method: "GET" })
  .middleware([requireDashboardAuth])
  .handler(async () => {
    const { fetchSheets } = await import("./sheets.server");
    return fetchSheets();
  });

export const createSheetMonth = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((input) => monthSchema.parse(input))
  .handler(async ({ data }) => {
    const { createMonth } = await import("./sheets.server");
    return createMonth(data);
  });

/** The month the panel opened by itself most recently, so every browser can show it. */
export const getLatestAutoMonth = createServerFn({ method: "GET" })
  .middleware([requireDashboardAuth])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { latestAutoMonth } = await import("./auto-month.server");
    return latestAutoMonth(supabaseAdmin);
  });

export const getSheetData = createServerFn({ method: "GET" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => z.object({ title: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ data }) => {
    const { fetchSheet } = await import("./sheets.server");
    return fetchSheet(data);
  });

const writeSchema = z.object({
  title: z.string().min(1).max(200),
  values: z.array(z.string().max(5000)).min(1).max(200),
});
export const appendSheetRow = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) => writeSchema.parse(d))
  .handler(async ({ data }) => {
    const { appendRow } = await import("./sheets.server");
    return appendRow(data);
  });

export const updateSheetRow = createServerFn({ method: "POST" })
  .middleware([requireDashboardAuth])
  .inputValidator((d) =>
    writeSchema.extend({ rowIndex: z.number().int().min(2).max(100000) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { updateRow } = await import("./sheets.server");
    return updateRow(data);
  });
