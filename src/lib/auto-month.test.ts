import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { planAutoMonth } from "./auto-month";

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
