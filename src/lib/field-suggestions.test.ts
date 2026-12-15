import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { earlierMonthTitles, fieldSuggestions, matchSuggestions } from "./field-suggestions";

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

  it("offers the values already used in every other column, VOLUME included", () => {
    const result = fieldSuggestions(
      ["CONFERÊNCIA", "ENTREGADOR", "ENVIO", "TRANSPORTADORA", "CLIENTE", "VOLUME"],
      [
        { "CONFERÊNCIA": "LEIA", ENTREGADOR: "ANDRE", ENVIO: "Retira", TRANSPORTADORA: "LASTRO", CLIENTE: "NILO", VOLUME: "10" },
        { "CONFERÊNCIA": "TRUE", ENTREGADOR: "", ENVIO: "RETIRA", TRANSPORTADORA: "", CLIENTE: "COTUCA", VOLUME: "2" },
      ],
    );
    assert.deepEqual(result, {
      "CONFERÊNCIA": ["LEIA", "SIM"],
      ENTREGADOR: ["ANDRE"],
      ENVIO: ["Retira"],
      TRANSPORTADORA: ["LASTRO"],
      CLIENTE: ["COTUCA", "NILO"],
      VOLUME: ["2", "10"],
    });
  });

  it("never offers a list for PEDIDO, NF, ENVIO DO P and ENTREGUE", () => {
    const row = { PEDIDO: "1", NF: "2", "ENVIO DO P": "01/12/2026", ENTREGUE: "02/12/2026" };
    assert.deepEqual(fieldSuggestions(Object.keys(row), [row]), {});
  });

  it("offers today's date in Brasília for DATA SAIDA", () => {
    const result = fieldSuggestions(["DATA SAIDA"], [], new Date("2026-12-16T01:30:00Z"));
    assert.deepEqual(result["DATA SAIDA"], ["15/12/2026"]);
  });

  it("also offers what was used in the month before", () => {
    const result = fieldSuggestions(
      ["R. SEPARAÇÃO"],
      [{ "R. SEPARAÇÃO": "Ana" }],
      new Date(),
      [{ headers: ["R. SEPARACAO"], rows: [{ "R. SEPARACAO": "Bruno" }, { "R. SEPARACAO": "ANA" }] }],
    );
    assert.deepEqual(result["R. SEPARAÇÃO"], ["Ana", "Bruno"]);
  });
});

describe("earlierMonthTitles", () => {
  const titles = ["ABRIL", "MAIO", "PEDIDOS DE MAIO", "NOVEMBRO", "DEZEMBRO", "JANEIRO"];

  it("uses two months: the open one and the one before it", () => {
    assert.deepEqual(earlierMonthTitles("DEZEMBRO", titles), ["NOVEMBRO"]);
    assert.deepEqual(earlierMonthTitles("MAIO", titles), ["ABRIL"]);
    assert.deepEqual(earlierMonthTitles("JANEIRO", titles), ["DEZEMBRO"]);
  });

  it("finds nothing when the month before has no tab", () => {
    assert.deepEqual(earlierMonthTitles("ABRIL", titles), []);
  });

  it("goes further back only when more months are asked for", () => {
    assert.deepEqual(earlierMonthTitles("JANEIRO", titles, 3), ["DEZEMBRO", "NOVEMBRO"]);
  });

  it("prefers the same year when titles carry one", () => {
    const withYears = ["DEZEMBRO 2025", "DEZEMBRO 2026", "JANEIRO 2027"];
    assert.deepEqual(earlierMonthTitles("JANEIRO 2027", withYears), ["DEZEMBRO 2026"]);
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
