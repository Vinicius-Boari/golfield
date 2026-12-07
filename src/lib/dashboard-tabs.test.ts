import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { removeDashboardTab, restoreDashboardTab, visibleTabTitles } from "./dashboard-tabs";

describe("Exclusão dos meses do painel", () => {
  it("permite remover qualquer mês, inclusive todos os meses fixos", () => {
    for (const title of ["ABRIL", "MAIO", "PEDIDOS DE MAIO", "DEZEMBRO"]) {
      const next = removeDashboardTab(title, ["DEZEMBRO"], []);
      assert.equal(visibleTabTitles(next.extraTabs, next.hiddenTabs).includes(title), false);
    }
  });
  it("mantém a exclusão ao restaurar as preferências salvas", () => {
    const next = removeDashboardTab(" maio ", ["DEZEMBRO"], []);
    const saved: typeof next = JSON.parse(JSON.stringify(next));
    assert.deepEqual(visibleTabTitles(saved.extraTabs, saved.hiddenTabs), ["ABRIL", "PEDIDOS DE MAIO", "DEZEMBRO"]);
  });
  it("permite adicionar novamente um mês excluído pelo botão mais", () => {
    const next = restoreDashboardTab("MAIO", [], ["MAIO"]);
    assert.equal(visibleTabTitles(next.extraTabs, next.hiddenTabs).includes("MAIO"), true);
    assert.equal(visibleTabTitles(next.extraTabs, next.hiddenTabs).filter((title) => title === "MAIO").length, 1);
  });
  it("permite deixar o painel sem nenhum mês selecionável", () => {
    assert.deepEqual(visibleTabTitles([], ["ABRIL", "MAIO", "PEDIDOS DE MAIO"]), []);
  });
});