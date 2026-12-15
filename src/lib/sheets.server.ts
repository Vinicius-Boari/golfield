import type { SheetMeta, SheetRow, SheetData } from "./sheets.functions";
import { z } from "zod";
import {
  canonicalSheetHeader,
  monthCreationRequests,
  monthSchema,
  visibleSheetHeaders,
} from "./sheet-month";

const SPREADSHEET_ID = "1LoDg7FS0Aadc9WX-lPYHF8QNS3dfPWelAVPBccH-q4c";
const GATEWAY = "https://connector-gateway.lovable.dev/google_sheets/v4";

function headers() {
  const k = process.env["LOVABLE_API_KEY"];
  const c = process.env["GOOGLE_SHEETS_API_KEY"];
  if (!k) throw new Error("LOVABLE_API_KEY missing");
  if (!c) throw new Error("GOOGLE_SHEETS_API_KEY missing");
  return {
    Authorization: `Bearer ${k}`,
    "X-Connection-Api-Key": c,
  };
}

async function fetchWithRetry(url: string, label: string, attempts = 5): Promise<Response> {
  let lastErr = "";
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { headers: headers() });
      if (res.ok) return res;
      if ([502, 503, 504, 429].includes(res.status) && i < attempts - 1) {
        lastErr = `HTTP ${res.status}`;
        // Longer backoff for 429
        const base = res.status === 429 ? 2000 : 500;
        await new Promise((r) => setTimeout(r, base * Math.pow(2, i)));
        continue;
      }
      throw new Error(`${label} failed ${res.status}: ${(await res.text()).slice(0, 200)}`);
    } catch (e) {
      if (i === attempts - 1) throw e;
      lastErr = (e as Error).message;
      await new Promise((r) => setTimeout(r, 500 * Math.pow(2, i)));
    }
  }
  throw new Error(`${label} failed after ${attempts} attempts: ${lastErr}`);
}

// Simple in-memory cache with TTL to avoid hitting Sheets API rate limits
const cache = new Map<string, { at: number; data: unknown }>();
const TTL_MS = 30_000; // 30s cache

async function cachedJSON(key: string, url: string, label: string) {
  const hit = cache.get(key);
  const now = Date.now();
  if (hit && now - hit.at < TTL_MS) return hit.data;
  try {
    const res = await fetchWithRetry(url, label);
    const j = await res.json();
    cache.set(key, { at: now, data: j });
    return j;
  } catch (e) {
    // On rate limit, return stale cache if available
    if (hit) return hit.data;
    throw e;
  }
}

export async function fetchSheets(force = false) {
  if (force) cache.delete("list");
  const raw = await cachedJSON(
    "list",
    `${GATEWAY}/spreadsheets/${SPREADSHEET_ID}?fields=sheets.properties,properties.title`,
    "Sheets list",
  );

  const j = z
    .object({
      sheets: z
        .array(
          z.object({
            properties: z.object({
              sheetId: z.number(),
              title: z.string(),
              gridProperties: z.object({ rowCount: z.number().optional() }).optional(),
            }),
          }),
        )
        .optional(),
      properties: z.object({ title: z.string().optional() }).optional(),
    })
    .parse(raw);
  const sheets: SheetMeta[] = (j.sheets ?? []).map((s) => ({
    id: s.properties.sheetId,
    title: s.properties.title,
    rowCount: s.properties.gridProperties?.rowCount ?? 0,
  }));
  return { title: j.properties?.title ?? "Planilha", sheets };
}

export async function createMonth(input: { title: string }) {
  const { title } = monthSchema.parse(input);
  cache.delete("list");
  const existing = await fetchSheets();
  if (
    existing.sheets.some(
      (sheet) => sheet.title.trim().toLocaleLowerCase("pt-BR") === title.toLocaleLowerCase("pt-BR"),
    )
  ) {
    throw new Error("Já existe uma aba com esse nome. Escolha outro nome.");
  }
  let id = crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
  id %= 2147483647;
  while (existing.sheets.some((sheet) => sheet.id === id)) id = (id + 1) % 2147483647;
  const response = await fetch(`${GATEWAY}/spreadsheets/${SPREADSHEET_ID}:batchUpdate`, {
    method: "POST",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({ requests: monthCreationRequests(title, id) }),
  });
  if (!response.ok) {
    throw new Error(`Não foi possível criar o mês (${response.status}): ${await response.text()}`);
  }
  cache.delete("list");
  return { title, id, rowCount: 1000 };
}

export function normalizeSheetHeaders(rawHeaders: string[]) {
  const seen = new Map<string, number>();
  const hasExplicitPedido = rawHeaders
    .slice(1)
    .some((header) => canonicalSheetHeader(header) === "PEDIDO");
  return rawHeaders.map((header, index) => {
    const firstHeader = index === 0 ? canonicalSheetHeader(header, 0) : null;
    const base =
      firstHeader === "E. PEDIDO"
        ? firstHeader
        : index === 0 && !hasExplicitPedido
          ? "PEDIDO"
          : ((index === 0 ? null : canonicalSheetHeader(header, index)) ?? header.trim()) ||
            `Col ${index + 1}`;
    const key = base.toLocaleLowerCase("pt-BR");
    const occurrence = (seen.get(key) ?? 0) + 1;
    seen.set(key, occurrence);
    return occurrence === 1 ? base : `${base} (${occurrence})`;
  });
}

export async function fetchSheet(data: { title: string }, force = false) {
  if (force) cache.delete(`data:${data.title}`);
  const range = `'${data.title.replace(/'/g, "''")}'!A1:Z10000`;
  const url = `${GATEWAY}/spreadsheets/${SPREADSHEET_ID}/values/${range}`;
  const raw = await cachedJSON(`data:${data.title}`, url, "Values fetch");
  const j = z.object({ values: z.array(z.array(z.string())).optional() }).parse(raw);
  const values = j.values ?? [];
  if (values.length === 0) {
    return { title: data.title, headers: [], sourceHeaders: [], rows: [] } satisfies SheetData;
  }
  const rawHeaders = normalizeSheetHeaders(values[0]);
  const rows: SheetRow[] = values.slice(1).map((r, i) => {
    const o: SheetRow = { __rowIndex: String(i + 2) } as SheetRow; // sheet row (1-based, +1 for header)
    rawHeaders.forEach((h, idx) => {
      o[h] = (r[idx] ?? "").toString();
    });
    return o;
  });
  const filtered = rows.filter((r) =>
    Object.entries(r).some(([k, v]) => k !== "__rowIndex" && v && v.trim() !== ""),
  );
  return {
    title: data.title,
    headers: visibleSheetHeaders(rawHeaders),
    sourceHeaders: rawHeaders,
    rows: filtered,
  } satisfies SheetData;
}

export async function appendRow(data: { title: string; values: string[] }) {
  // Write right after the last filled row instead of relying on Sheets' table
  // detection, which can insert at the top when the sheet has gaps or headers.
  const quoted = data.title.replace(/'/g, "''");
  const res0 = await fetchWithRetry(
    `${GATEWAY}/spreadsheets/${SPREADSHEET_ID}/values/'${quoted}'!A1:Z`,
    "Values fetch",
  );
  const j = z.object({ values: z.array(z.array(z.string())).optional() }).parse(await res0.json());
  const values = j.values ?? [];
  let last = 0;
  values.forEach((row, i) => {
    if (row.some((v) => (v ?? "").trim() !== "")) last = i + 1;
  });
  await updateRow({ title: data.title, rowIndex: Math.max(last, 1) + 1, values: data.values });
  return { ok: true };
}

function colLetter(n: number): string {
  let s = "";
  let x = n;
  while (x > 0) {
    const m = (x - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    x = Math.floor((x - 1) / 26);
  }
  return s;
}

export async function updateRow(data: { title: string; rowIndex: number; values: string[] }) {
  const lastCol = colLetter(data.values.length);
  const range = `'${data.title.replace(/'/g, "''")}'!A${data.rowIndex}:${lastCol}${data.rowIndex}`;
  const url = `${GATEWAY}/spreadsheets/${SPREADSHEET_ID}/values/${range}?valueInputOption=USER_ENTERED`;
  const res = await fetch(url, {
    method: "PUT",
    headers: { ...headers(), "Content-Type": "application/json" },
    body: JSON.stringify({ values: [data.values] }),
  });
  if (!res.ok) {
    throw new Error(`Update failed ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  cache.delete(`data:${data.title}`);
  return { ok: true };
}
