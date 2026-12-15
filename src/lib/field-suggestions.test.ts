import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fieldSuggestions, matchSuggestions } from "./field-suggestions";

describe("fieldSuggestions", () => {
  const headers = ["PEDIDO", "CLIENTE", "LIBERADO", "IMPRESSO", "R. SEPARAÇÃO", "OK"];
  const rows = [
    { "R. SEPARAÇÃO": "Marcos" },
    { "R. SEPARAÇÃO": " ana " },
    { "R. SEPARAÇÃO": "MARCOS" },
    { "R. SEPARAÇÃO": "" },
  ];

  it("offers SIM and NÃO for LIBERADO and IMPRESSO, and OK for OK", () => {
    const result = fieldSuggestions(headers, rows);
    assert.deepEqual(result["LIBERADO"], ["SIM", "NÃO"]);
    assert.deepEqual(result["IMPRESSO"], ["SIM", "NÃO"]);
    assert.deepEqual(result["OK"], ["OK"]);
  });

  it("offers each responsible already used in the month once", () => {
    assert.deepEqual(fieldSuggestions(headers, rows)["R. SEPARAÇÃO"], ["ana", "Marcos"]);
  });

  it("offers the values already used for people, shipping and client columns", () => {
    const result = fieldSuggestions(
      ["CONFERÊNCIA", "ENTREGADOR", "ENVIO", "TRANSPORTADORA", "CLIENTE"],
      [
        { "CONFERÊNCIA": "LEIA", ENTREGADOR: "ANDRE", ENVIO: "Retira", TRANSPORTADORA: "LASTRO", CLIENTE: "NILO" },
        { "CONFERÊNCIA": "TRUE", ENTREGADOR: "", ENVIO: "RETIRA", TRANSPORTADORA: "", CLIENTE: "COTUCA" },
      ],
    );
    assert.deepEqual(result, {
      "CONFERÊNCIA": ["LEIA"],
      ENTREGADOR: ["ANDRE"],
      ENVIO: ["Retira"],
      TRANSPORTADORA: ["LASTRO"],
      CLIENTE: ["COTUCA", "NILO"],
    });
  });

  it("offers today's date in Brasília for the date columns", () => {
    const result = fieldSuggestions(["ENTREGUE", "ENVIO DO P"], [], new Date("2026-12-16T01:30:00Z"));
    assert.deepEqual(result["ENTREGUE"], ["15/12/2026"]);
    assert.deepEqual(result["ENVIO DO P"], ["15/12/2026"]);
  });

  it("leaves the other columns as free text", () => {
    const result = fieldSuggestions(["PEDIDO", "NF", "VOLUME"], [{ PEDIDO: "1", NF: "2", VOLUME: "3" }]);
    assert.deepEqual(result, {});
  });
});

describe("matchSuggestions", () => {
  it("shows every option while nothing is typed", () => {
    assert.deepEqual(matchSuggestions(["SIM", "NÃO"], "  "), ["SIM", "NÃO"]);
  });

  it("filters by what was typed, ignoring case and accents", () => {
    assert.deepEqual(matchSuggestions(["SIM", "NÃO"], "na"), ["NÃO"]);
    assert.deepEqual(matchSuggestions(["Ana", "Marcos", "Mariana"], "mar"), ["Marcos", "Mariana"]);
    assert.deepEqual(matchSuggestions(["SIM", "NÃO"], "talvez"), []);
  });
});
