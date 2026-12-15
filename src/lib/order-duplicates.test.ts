import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { findDuplicateOrders } from "./order-duplicates";

describe("findDuplicateOrders", () => {
  const headers = ["E. PEDIDO", "PEDIDO", "CLIENTE", "NF"];
  const rows = [
    { __rowIndex: "2", "E. PEDIDO": "01/12", PEDIDO: "1001", CLIENTE: "NILO", NF: "555" },
    { __rowIndex: "3", "E. PEDIDO": "02/12", PEDIDO: "1002", CLIENTE: "COTUCA", NF: "" },
    { __rowIndex: "4", "E. PEDIDO": "02/12", PEDIDO: "1002", CLIENTE: "COTUCA", NF: "SIM" },
  ];

  it("warns when the order number already exists in the month", () => {
    assert.deepEqual(findDuplicateOrders(headers, rows, { PEDIDO: " 1001 " }), [
      { column: "PEDIDO", value: "1001", lines: ["2"], client: "NILO" },
    ]);
  });

  it("warns when the NF already exists and lists every line of a repeated order", () => {
    assert.deepEqual(findDuplicateOrders(headers, rows, { PEDIDO: "1002", NF: "555" }), [
      { column: "PEDIDO", value: "1002", lines: ["3", "4"], client: "COTUCA" },
      { column: "NF", value: "555", lines: ["2"], client: "NILO" },
    ]);
  });

  it("says nothing for a new number, a blank field or an NF without a number", () => {
    assert.deepEqual(findDuplicateOrders(headers, rows, { PEDIDO: "2000", NF: "" }), []);
    assert.deepEqual(findDuplicateOrders(headers, rows, { PEDIDO: "", NF: "SIM" }), []);
  });

  it("does not compare the line being edited with itself", () => {
    assert.deepEqual(findDuplicateOrders(headers, rows, { PEDIDO: "1001", NF: "555" }, "2"), []);
    assert.equal(findDuplicateOrders(headers, rows, { PEDIDO: "1002" }, "3")[0]?.lines.join(), "4");
  });

  it("uses the first column as the order number in months without a PEDIDO column", () => {
    const old = [{ __rowIndex: "2", "Col 1": "77", NF: "" }];
    assert.equal(findDuplicateOrders(["Col 1", "NF"], old, { "Col 1": "77" })[0]?.column, "Col 1");
  });
});
