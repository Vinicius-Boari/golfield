import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyFieldChanges, nextBrasiliaMidnight, chatMessageSchema } from "./chat-contract";
import {
  dashboardViewSchema,
  filterDashboardRows,
  validOrderRows,
  dashboardMetrics,
} from "./dashboard-view";

describe("GolField chat rules", () => {
  it("keeps authorization only until the next midnight in Brasilia", () => {
    assert.equal(
      nextBrasiliaMidnight(new Date("2026-12-02T12:26:00Z")).toISOString(),
      "2026-12-03T03:00:00.000Z",
    );
    assert.equal(
      nextBrasiliaMidnight(new Date("2026-12-03T02:59:59Z")).toISOString(),
      "2026-12-03T03:00:00.000Z",
    );
  });
  it("changes NF without changing fields the user did not request", () => {
    assert.deepEqual(
      applyFieldChanges(
        ["PEDIDO", "NF", "CLIENTE"],
        ["102", "", "Ana"],
        [{ column: "NF", value: "550" }],
      ),
      ["102", "550", "Ana"],
    );
  });
  it("rejects unknown spreadsheet columns before making a change", () => {
    assert.throws(
      () =>
        applyFieldChanges(
          ["PEDIDO", "NF"],
          ["102", ""],
          [{ column: "COLUNA_INEXISTENTE", value: "550" }],
        ),
      /Coluna não encontrada/,
    );
  });
  it("excludes records without a number in PEDIDO from the AI and dashboard", () => {
    const rows = [
      { PEDIDO: "", NF: "550" },
      { PEDIDO: "TOTAL", NF: "" },
      { PEDIDO: "102", NF: "551" },
    ];
    assert.deepEqual(validOrderRows(["PEDIDO", "NF"], rows), [rows[2]]);
  });
  it("matches the NF yes and no filters shown on the dashboard", () => {
    const rows = [
      { PEDIDO: "102", NF: "550" },
      { PEDIDO: "103", NF: "" },
    ];
    const yes = filterDashboardRows(
      ["PEDIDO", "NF"],
      rows,
      dashboardViewSchema.parse({ filters: { NF: "__has_nf__" } }),
    );
    const no = filterDashboardRows(
      ["PEDIDO", "NF"],
      rows,
      dashboardViewSchema.parse({ filters: { NF: "__no_nf__" } }),
    );
    assert.equal(yes[0]?.PEDIDO, "102");
    assert.equal(no[0]?.PEDIDO, "103");
    assert.equal(yes.length, 1);
    assert.equal(no.length, 1);
  });
  it("counts Entregue from the OK column", () => {
    assert.equal(
      dashboardMetrics(
        ["PEDIDO", "LIBERADO", "OK"],
        [
          { PEDIDO: "102", LIBERADO: "TRUE", OK: "OK" },
          { PEDIDO: "103", LIBERADO: "FALSE", OK: "" },
        ],
      ).entregue,
      1,
    );
  });
  it("retains text and tool results in the saved message parts", () => {
    const message = chatMessageSchema.parse({
      id: "msg_example",
      role: "assistant",
      parts: [
        { type: "text", text: "Pedido localizado" },
        {
          type: "dynamic-tool",
          toolName: "find_order",
          toolCallId: "call_example",
          input: { order: "102" },
          state: "output-available",
          output: { text: "1 registro encontrado" },
        },
      ],
    });
    assert.equal(message.parts.length, 2);
    assert.equal(message.parts[1]?.type, "dynamic-tool");
  });
});
