import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { applyFieldChanges, nextBrasiliaMidnight, chatMessageSchema } from "./chat-contract";
import {
  dashboardViewSchema,
  filterDashboardRows,
  validOrderRows,
  orderColumns,
  dashboardMetrics,
} from "./dashboard-view";
import { normalizeSheetHeaders } from "./sheets.server";
import { visibleSheetHeaders } from "./sheet-month";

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
  it("ignores spaces around a search for an order number or any other information", () => {
    const rows = [
      { PEDIDO: "2070601", CLIENTE: "RIKELMY" },
      { PEDIDO: "102", CLIENTE: "ANA" },
    ];
    for (const search of [" 2070601 ", " RIKELMY "]) {
      const filtered = filterDashboardRows(
        ["PEDIDO", "CLIENTE"],
        rows,
        dashboardViewSchema.parse({ search }),
      );
      assert.deepEqual(filtered, [rows[0]]);
    }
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
  it("counts only rows with an order number in Col 1", () => {
    const headers = ["Col 1", "NF", "LIBERADO", "OK"];
    const rows = [
      { "Col 1": "2084801", NF: "", LIBERADO: "TRUE", OK: "OK" },
      { "Col 1": " ", NF: "550", LIBERADO: "TRUE", OK: "OK" },
      { "Col 1": "TOTAL", NF: "", LIBERADO: "TRUE", OK: "OK" },
    ];
    assert.deepEqual(validOrderRows(headers, rows), [rows[0]]);
    assert.deepEqual(dashboardMetrics(headers, rows), {
      total: 1,
      liberado: 1,
      naoLiberado: 0,
      entregue: 1,
    });
  });
  it("keeps the first column as Pedido even when another column has the same title", () => {
    assert.deepEqual(normalizeSheetHeaders(["CLIENTE", "NF", "LIBERADO", "CLIENTE", "CLIENTE"]), [
      "PEDIDO",
      "NF",
      "LIBERADO",
      "CLIENTE",
      "CLIENTE (2)",
    ]);
  });
  it("keeps E. PEDIDO separate when normalizing the new spreadsheet layout", () => {
    assert.deepEqual(normalizeSheetHeaders(["E. PEDIDO", "PEDIDO", "CLIENTE"]), [
      "E. PEDIDO",
      "PEDIDO",
      "CLIENTE",
    ]);
  });
  it("uses an existing PEDIDO column instead of renaming another first column", () => {
    const normalized = normalizeSheetHeaders(["Col 1", "PEDIDO", "CLIENTE"]);
    assert.deepEqual(normalized, ["Col 1", "PEDIDO", "CLIENTE"]);
    assert.deepEqual(visibleSheetHeaders(normalized), ["Col 1", "PEDIDO", "CLIENTE"]);
  });
  it("always reads the first column as Pedido, whatever its title", () => {
    const rows = [
      { CLIENTE: "", NF: "102" },
      { CLIENTE: "103", NF: "" },
      { CLIENTE: "104", NF: "104" },
      { CLIENTE: "", NF: "" },
    ];
    assert.deepEqual(validOrderRows(["CLIENTE", "NF"], rows), [rows[1], rows[2]]);
  });
  it("does not count other filled fields as an order", () => {
    assert.equal(validOrderRows(["CLIENTE", "NF"], [{ CLIENTE: "Ana", NF: "550" }]).length, 0);
  });
  it("counts Entregue from the requested ENTREGUE column", () => {
    assert.equal(
      dashboardMetrics(
        ["PEDIDO", "LIBERADO", "ENTREGUE"],
        [
          { PEDIDO: "102", LIBERADO: "TRUE", ENTREGUE: "SIM" },
          { PEDIDO: "103", LIBERADO: "FALSE", ENTREGUE: "" },
        ],
      ).entregue,
      1,
    );
  });
  it("uses PEDIDO, not E. PEDIDO, to identify and count orders", () => {
    const headers = ["E. PEDIDO", "PEDIDO", "CLIENTE"];
    const rows = [
      { "E. PEDIDO": "999", PEDIDO: "", CLIENTE: "Sem número" },
      { "E. PEDIDO": "", PEDIDO: "102", CLIENTE: "Ana" },
    ];
    assert.deepEqual(orderColumns(headers), ["PEDIDO"]);
    assert.deepEqual(validOrderRows(headers, rows), [rows[1]]);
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
