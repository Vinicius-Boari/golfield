import { z } from "zod";

export const MONTH_HEADERS = [
  "E. PEDIDO",
  "PEDIDO",
  "CLIENTE",
  "LIBERADO",
  "IMPRESSO",
  "L. SEPARAÇÂO",
  "R. SEPARAÇÃO",
  "CONFERÊNCIA",
  "VOLUME",
  "L. ENTREGA",
  "NF",
  "ENVIO",
  "ENTREGADOR",
  "TRANSPORTADORA",
  "ENTREGUE",
  "OBSERVAÇÂO",
] as const;

const folded = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()
    .toUpperCase();

const canonicalByAlias = new Map(
  MONTH_HEADERS.map((header) => [folded(header), header] as const),
);

/** Returns the real title used by the dashboard, or null for legacy/hidden columns. */
export function canonicalSheetHeader(header: string, index = 1) {
  const alias = folded(header);
  if (index === 0 && alias !== "E PEDIDO") return "PEDIDO";
  return canonicalByAlias.get(alias) ?? null;
}

/**
 * Current months keep all their physical data, but only known columns are shown,
 * in the exact requested order. Missing columns are simply omitted.
 */
export function visibleSheetHeaders(headers: string[]) {
  const byCanonicalName = new Map<string, string>();
  headers.forEach((header) => {
    const canonical = canonicalSheetHeader(header);
    if (canonical && !byCanonicalName.has(canonical)) byCanonicalName.set(canonical, header);
  });
  return MONTH_HEADERS.map((canonical) => byCanonicalName.get(canonical)).filter(
    (header): header is string => Boolean(header),
  );
}

export const monthSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Digite o nome do mês.")
    .max(100, "Use no máximo 100 caracteres.")
    .refine(
      (title) =>
        !["[", "]", ":", "*", "?", "/", String.fromCharCode(92)].some((character) =>
          title.includes(character),
        ),
      "O nome contém um caractere não permitido.",
    ),
});

export function monthCreationRequests(title: string, sheetId: number) {
  return [
    {
      addSheet: {
        properties: {
          sheetId,
          title,
          gridProperties: { rowCount: 1000, columnCount: MONTH_HEADERS.length, frozenRowCount: 1 },
        },
      },
    },
    {
      updateCells: {
        start: { sheetId, rowIndex: 0, columnIndex: 0 },
        rows: [
          {
            values: MONTH_HEADERS.map((header) => ({ userEnteredValue: { stringValue: header } })),
          },
        ],
        fields: "userEnteredValue",
      },
    },
  ];
}
