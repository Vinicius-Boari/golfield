// Where one order stands, decided by code so the automatic reports never guess it from raw cells.
import { deliveredColumn, isDelivered } from "./dashboard-view";

const key = (header: string) =>
  header
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
const YES = new Set(["TRUE", "VERDADEIRO", "SIM", "OK"]);

export type OrderStatus = {
  entregue: boolean;
  liberado: boolean;
  /** What is still missing; always empty once the delivery was recorded. */
  pendencias: string[];
};

export function orderStatus(headers: string[], row: Record<string, string>): OrderStatus {
  const value = (name: string) => {
    const header = headers.find((item) => key(item) === name);
    return header === undefined ? null : (row[header] ?? "").trim();
  };
  const released = value("LIBERADO");
  const liberado = released !== null && YES.has(released.toUpperCase());
  const deliveredCol = deliveredColumn(headers);
  if (deliveredCol && isDelivered(row[deliveredCol]))
    return { entregue: true, liberado, pendencias: [] };
  const pendencias: string[] = [];
  if (released !== null && !liberado) pendencias.push("não liberado");
  const printed = value("IMPRESSO");
  if (printed !== null && !YES.has(printed.toUpperCase())) pendencias.push("não impresso");
  if (value("RSEPARACAO") === "") pendencias.push("sem responsável pela separação");
  if (value("CONFERENCIA") === "") pendencias.push("sem conferência");
  if (deliveredCol) pendencias.push(`sem baixa de entrega (${deliveredCol.trim()} em branco)`);
  return { entregue: false, liberado, pendencias };
}

/** Totals of the whole month for the report, so limits on the listed orders never change a number. */
export function monthSummary(headers: string[], rows: Record<string, string>[]) {
  const all = rows.map((row) => orderStatus(headers, row));
  const open = all.filter((status) => !status.entregue);
  return {
    totalDePedidos: all.length,
    liberados: all.filter((status) => status.liberado).length,
    naoLiberados: all.filter((status) => !status.liberado).length,
    entreguesComBaixa: all.length - open.length,
    aguardandoBaixaDeEntrega: open.length,
    liberadosAguardandoBaixa: open.filter((status) => status.liberado).length,
    // Same count the panel shows as "Não preenchido": every order, delivered or not.
    emBrancoPorColuna: Object.fromEntries(
      headers.map((header) => {
        const blank = rows.map((row, index) => ({ row, status: all[index] })).filter(({ row }) => !(row[header] ?? "").trim());
        return [
          header.trim(),
          { total: blank.length, jaEntregues: blank.filter(({ status }) => status?.entregue).length },
        ];
      }),
    ),
  };
}

/** Only release counts belong in the middle Operations section of WhatsApp reports. */
export function whatsappOperationSummary(headers: string[], rows: Record<string, string>[]) {
  return { naoLiberados: rows.filter((row) => !orderStatus(headers, row).liberado).length };
}

/** Columns left blank in one order, as the panel marks them "Não preenchido". */
export function blankColumns(headers: string[], row: Record<string, string>) {
  return headers.filter((header) => !(row[header] ?? "").trim()).map((header) => header.trim());
}
