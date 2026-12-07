import { z } from "zod";

export const MONTH_HEADERS = [
  "Pedido",
  "NF",
  "ENVIO DO P",
  "LIBERADO",
  "CLIENTE",
  "IMPRESSO",
  "R. SEPARAÇÂO",
  "CONFERENCIA",
  "VOLUME",
  "ENTREGADOR",
  "ENVIO",
  "OK",
  "FATURADO",
  "ENTREGUE",
  "TRANSPORTADORA",
] as const;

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
