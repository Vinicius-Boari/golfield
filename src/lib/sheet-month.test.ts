import { describe, it as test } from "node:test";
import assert from "node:assert/strict";
import {
  MONTH_HEADERS,
  monthCreationRequests,
  monthSchema,
  visibleSheetHeaders,
} from "./sheet-month";
import { normalizeSheetHeaders } from "./sheets.server";

describe("Criação e ordem dos meses", () => {
  test("cria o nome escolhido e as dezesseis colunas na ordem exata solicitada", () => {
    const input = monthSchema.parse({ title: "  Meu mês 2027  " });
    const requests = monthCreationRequests(input.title, 123);
    assert.equal(requests[0]?.addSheet?.properties.title, "Meu mês 2027");
    assert.deepEqual(
      requests[1]?.updateCells?.rows[0]?.values.map((cell) => cell.userEnteredValue.stringValue),
      [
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
      ],
    );
    assert.equal(MONTH_HEADERS.length, 16);
    assert.deepEqual(requests[1]?.updateCells?.start, {
      sheetId: 123,
      rowIndex: 0,
      columnIndex: 0,
    });
  });

  test("mantém todas as colunas antigas na ordem original, incluindo ENVIO DO P e OK", () => {
    const headers = [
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
    ];
    assert.deepEqual(visibleSheetHeaders(normalizeSheetHeaders(headers)), [
      "PEDIDO",
      "NF",
      "ENVIO DO P",
      "LIBERADO",
      "CLIENTE",
      "IMPRESSO",
      "R. SEPARAÇÃO",
      "CONFERÊNCIA",
      "VOLUME",
      "ENTREGADOR",
      "ENVIO",
      "OK",
      "FATURADO",
      "ENTREGUE",
      "TRANSPORTADORA",
    ]);
  });

  test("não adiciona colunas ausentes a uma planilha existente", () => {
    assert.deepEqual(
      visibleSheetHeaders(["E. PEDIDO", "PEDIDO", "L. ENTREGA", "OBSERVAÇÃO"]),
      ["E. PEDIDO", "PEDIDO", "L. ENTREGA", "OBSERVAÇÃO"],
    );
  });

  test("rejeita nomes vazios ou incompatíveis com a planilha", () => {
    assert.equal(monthSchema.safeParse({ title: " " }).success, false);
    assert.equal(monthSchema.safeParse({ title: "Mês/2027" }).success, false);
  });
});
