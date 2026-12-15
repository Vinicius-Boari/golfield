import assert from "node:assert/strict";
import { test } from "node:test";
import { orderHiddenWithoutNumber } from "./dashboard-view";

const headers = ["PEDIDO", "NF", "CLIENTE"];

test("a record whose PEDIDO has no number is flagged as hidden from the list", () => {
  assert.equal(orderHiddenWithoutNumber(headers, { PEDIDO: "TESTE" }), true);
  assert.equal(orderHiddenWithoutNumber(headers, { PEDIDO: "", CLIENTE: "ANA" }), true);
});

test("a record with a number in PEDIDO, or an untouched form, is not flagged", () => {
  assert.equal(orderHiddenWithoutNumber(headers, { PEDIDO: "20668" }), false);
  assert.equal(orderHiddenWithoutNumber(headers, {}), false);
});
