import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { blankColumns, monthSummary, orderStatus, whatsappOperationSummary } from "./order-status";
import { dashboardMetrics } from "./dashboard-view";

const headers = ["PEDIDO", "NF", "ENVIO DO P", "LIBERADO", "CLIENTE", "IMPRESSO", "R. SEPARAÇÃO", "CONFERÊNCIA", "VOLUME", "ENTREGADOR", "ENVIO", "OK", "ENTREGUE", "TRANSPORTADORA"];
const order = (values: string[]) => Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
// Real shapes from December: the delivery is recorded as a date in ENTREGUE, with or without OK.
const delivered = order(["2085901", "", "01/12/2026", "TRUE", "COTUCA", "TRUE", "MARCOS", "LEIA", "1 CX", "ANDRE", "Transportadora", "", "01/12/2026", ""]);
const open = order(["2109901", "", "10/12/2026", "TRUE", "S.L .SOUZA", "TRUE", "BRENO", "ALINE", "1 CAIXA", "", "LOJA", "", "", ""]);
const fresh = order(["2130001", "", "15/12/2026", "", "NOVO", "", "", "", "", "", "", "", "", ""]);

describe("situação do pedido na mensagem automática", () => {
  it("a parte Operação conta apenas não liberados, independentemente de separação e conferência", () => {
    const releasedWithoutCheck = { ...open, "R. SEPARAÇÃO": "", "CONFERÊNCIA": "" };
    const notReleasedWithCheck = { ...fresh, LIBERADO: "FALSE", "R. SEPARAÇÃO": "MARCOS", "CONFERÊNCIA": "LEIA" };
    assert.deepEqual(whatsappOperationSummary(headers, [delivered, releasedWithoutCheck, notReleasedWithCheck, fresh]), { naoLiberados: 2 });
    assert.deepEqual(whatsappOperationSummary(headers, [delivered, releasedWithoutCheck]), { naoLiberados: 0 });
  });
  it("pedido com data em ENTREGUE recebeu baixa e não tem pendência", () => {
    assert.deepEqual(orderStatus(headers, delivered), { entregue: true, liberado: true, pendencias: [] });
  });
  it("pedido liberado sem data em ENTREGUE só aguarda a baixa", () => {
    assert.deepEqual(orderStatus(headers, open).pendencias, ["sem baixa de entrega (ENTREGUE em branco)"]);
  });
  it("pedido recém-lançado lista tudo o que falta", () => {
    assert.deepEqual(orderStatus(headers, fresh).pendencias, [
      "não liberado",
      "não impresso",
      "sem responsável pela separação",
      "sem conferência",
      "sem baixa de entrega (ENTREGUE em branco)",
    ]);
  });
  it("os totais contam as datas de ENTREGUE como entregues", () => {
    const rows = [delivered, open, fresh];
    assert.equal(dashboardMetrics(headers, rows).entregue, 1);
    const summary = monthSummary(headers, rows);
    assert.equal(summary.entreguesComBaixa, 1);
    assert.equal(summary.aguardandoBaixaDeEntrega, 2);
    assert.equal(summary.liberadosAguardandoBaixa, 1);
  });
  it("conta toda coluna em branco, inclusive em pedido já entregue", () => {
    const deliveredNoCheck = { ...delivered, PEDIDO: "2090001", "CONFERÊNCIA": "" };
    const summary = monthSummary(headers, [delivered, deliveredNoCheck, open, fresh]);
    assert.deepEqual(summary.emBrancoPorColuna["CONFERÊNCIA"], { total: 2, jaEntregues: 1 });
    assert.deepEqual(summary.emBrancoPorColuna["PEDIDO"], { total: 0, jaEntregues: 0 });
    assert.ok(blankColumns(headers, deliveredNoCheck).includes("CONFERÊNCIA"));
  });
});
