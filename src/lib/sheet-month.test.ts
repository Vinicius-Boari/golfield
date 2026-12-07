import { describe, it as test } from "node:test";
import assert from "node:assert/strict";
import { monthCreationRequests, monthSchema } from "./sheet-month";

describe("Criação de mês", () => {
  test("cria o nome escolhido e os quinze cabeçalhos na ordem solicitada", () => {
    const input = monthSchema.parse({ title: "  Meu mês 2027  " });
    const requests = monthCreationRequests(input.title, 123);
    assert.equal(requests[0]?.addSheet?.properties.title, "Meu mês 2027");
    assert.deepEqual(
      requests[1]?.updateCells?.rows[0]?.values.map((cell) => cell.userEnteredValue.stringValue),
      [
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
      ],
    );
    assert.deepEqual(requests[1]?.updateCells?.start, {
      sheetId: 123,
      rowIndex: 0,
      columnIndex: 0,
    });
  });
  test("rejeita nomes vazios ou incompatíveis com a planilha", () => {
    assert.equal(monthSchema.safeParse({ title: " " }).success, false);
    assert.equal(monthSchema.safeParse({ title: "Mês/2027" }).success, false);
  });
});
