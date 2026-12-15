import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { latestMonthTitle, planAutoMonth } from "./auto-month";

describe("planAutoMonth", () => {
  const tabs = ["ABRIL", "MAIO", "PEDIDOS DE MAIO", "NOVEMBRO", "DEZEMBRO"];

  it("opens the new month by its name on day 1 in Brasília", () => {
    // 01/01/2027 00:05 in Brasília.
    const plan = planAutoMonth(new Date("2027-01-01T03:05:00Z"), tabs);
    assert.deepEqual(plan, { period: "2027-01", day: 1, title: "JANEIRO", sameNameTabs: [] });
  });

  it("still counts as the last day of the month before midnight in Brasília", () => {
    const plan = planAutoMonth(new Date("2027-01-01T02:30:00Z"), tabs);
    assert.equal(plan.period, "2026-12");
    assert.equal(plan.day, 31);
  });

  it("adds the year when a tab with the same month name already exists", () => {
    const plan = planAutoMonth(new Date("2027-04-01T12:00:00Z"), tabs);
    assert.equal(plan.title, "ABRIL 2027");
    assert.deepEqual(plan.sameNameTabs, ["ABRIL"]);
  });

  it("creates nothing when the month of this year already has a tab", () => {
    const plan = planAutoMonth(new Date("2027-04-01T12:00:00Z"), [...tabs, "Abril 2027"]);
    assert.equal(plan.title, null);
  });

  it("writes MARÇO with its accent and recognises it without one", () => {
    assert.equal(planAutoMonth(new Date("2027-03-01T12:00:00Z"), tabs).title, "MARÇO");
    assert.equal(planAutoMonth(new Date("2027-03-01T12:00:00Z"), ["MARCO"]).title, "MARÇO 2027");
  });
});

describe("mês analisado pela mensagem automática da IA", () => {
  const real = ["PEDIDOS DE FEVEREIRO", "MARÇO", "MAIO", "ABRIL", "JUNHO ", "julh", "NOVEMBRO", "DEZEMBRO"];

  it("usa sempre o mês mais recente, não um mês escolhido antes", () => {
    assert.equal(latestMonthTitle(new Date("2026-12-15T19:00:00Z"), real), "DEZEMBRO");
    assert.equal(latestMonthTitle(new Date("2027-01-04T12:00:00Z"), [...real, "JANEIRO"]), "JANEIRO");
  });

  it("fica no mês anterior enquanto a aba do mês novo não existe", () => {
    assert.equal(latestMonthTitle(new Date("2027-01-01T03:01:00Z"), real), "DEZEMBRO");
  });

  it("não confunde a aba antiga de mesmo nome com o mês novo", () => {
    const tabs = [...real, "JANEIRO"];
    assert.equal(latestMonthTitle(new Date("2027-02-01T03:01:00Z"), tabs), "JANEIRO");
    assert.equal(latestMonthTitle(new Date("2027-02-03T12:00:00Z"), [...tabs, "FEVEREIRO 2027"]), "FEVEREIRO 2027");
  });

  it("não devolve mês algum quando a planilha não tem aba de mês", () => {
    assert.equal(latestMonthTitle(new Date("2026-12-15T19:00:00Z"), ["planilha de vendas"]), null);
  });
});
