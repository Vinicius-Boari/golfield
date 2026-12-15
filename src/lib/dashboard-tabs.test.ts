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
describe("Menu ao abrir um mês novo sozinho", () => {
  it("deixa à mostra só o mês criado e o anterior, escondendo os demais sem apagar", async () => {
    const { tabsForNewMonth } = await import("./dashboard-tabs");
    const sheets = ["ABRIL", "MAIO", "PEDIDOS DE MAIO", "NOVEMBRO", "DEZEMBRO", "JANEIRO"];
    const next = tabsForNewMonth("JANEIRO", sheets, []);
    assert.deepEqual(visibleTabTitles(next.extraTabs, next.hiddenTabs), ["DEZEMBRO", "JANEIRO"]);
    const restored = restoreDashboardTab("MAIO", next.extraTabs, next.hiddenTabs);
    assert.deepEqual(visibleTabTitles(restored.extraTabs, restored.hiddenTabs), [
      "MAIO",
      "DEZEMBRO",
      "JANEIRO",
    ]);
  });

  it("mostra só o mês criado quando o anterior não tem aba", async () => {
    const { tabsForNewMonth } = await import("./dashboard-tabs");
    const next = tabsForNewMonth("MARÇO", ["ABRIL", "MAIO", "MARÇO"], ["ABRIL"]);
    assert.deepEqual(visibleTabTitles(next.extraTabs, next.hiddenTabs), ["MARÇO"]);
  });
});
