import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export type SheetMeta = { id: number; title: string; rowCount: number };

export type SheetRow = Record<string, string> & { __rowIndex: string };
export type SheetData = {
  title: string;
  headers: string[];
  rows: SheetRow[];
};

export const listSheets = createServerFn({ method: "GET" }).handler(async () => {
  const { fetchSheets } = await import("./sheets.server");
  return fetchSheets();
});

export const getSheetData = createServerFn({ method: "GET" })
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
  .inputValidator((d) => writeSchema.parse(d))
  .handler(async ({ data }) => {
    const { appendRow } = await import("./sheets.server");
    return appendRow(data);
  });

export const updateSheetRow = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    writeSchema.extend({ rowIndex: z.number().int().min(2).max(100000) }).parse(d),
  )
  .handler(async ({ data }) => {
    const { updateRow } = await import("./sheets.server");
    return updateRow(data);
  });
