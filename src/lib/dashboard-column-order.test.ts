import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { dashboardColumnOrder } from "./dashboard-column-order";

describe("Ordem visual de Dezembro", () => {
  const headers = ["PEDIDO", "NF", "ENVIO DO P", "LIBERADO", "CLIENTE", "IMPRESSO", "R. SEPARAÇÃO", "CONFERÊNCIA", "VOLUME", "ENTREGADOR", "ENVIO", "OK", "ENTREGUE", "TRANSPORTADORA"];
  it("troca apenas VOLUME e ENTREGUE em Dezembro sem modificar a ordem de origem", () => {
    const original = [...headers];
    const expected = [...headers];
    expected[8] = "ENTREGUE";
    expected[12] = "VOLUME";
    assert.deepEqual(dashboardColumnOrder("DEZEMBRO", headers), expected);
    assert.deepEqual(headers, original);
  });
  it("preserva a ordem de todos os outros meses", () => {
    for (const month of ["NOVEMBRO", "MAIO", "JANEIRO", "DEZEMBRO 2027"]) {
      assert.deepEqual(dashboardColumnOrder(month, headers), headers);
    }
  });
  it("não inventa nem remove colunas quando falta uma delas", () => {
    for (const columns of [["PEDIDO", "VOLUME", "OK"], ["PEDIDO", "ENTREGUE"], []]) {
      assert.deepEqual(dashboardColumnOrder("DEZEMBRO", columns), columns);
    }
  });
  it("aceita o nome Volumes sem renomear a coluna", () => {
    assert.deepEqual(dashboardColumnOrder(" dezembro ", ["Volumes", "OK", "Entregue"]), ["Entregue", "OK", "Volumes"]);
  });
});