import { describe, it as test } from "node:test";
import assert from "node:assert/strict";
import { displayBooleanValue, sheetValueFromDisplay } from "./boolean-labels";

describe("Rótulos SIM / NÃO", () => {
  test("mostra SIM no lugar de TRUE e NÃO no lugar de FALSE", () => {
    assert.equal(displayBooleanValue("TRUE"), "SIM");
    assert.equal(displayBooleanValue("true"), "SIM");
    assert.equal(displayBooleanValue(" VERDADEIRO "), "SIM");
    assert.equal(displayBooleanValue("FALSE"), "NÃO");
    assert.equal(displayBooleanValue("false"), "NÃO");
    assert.equal(displayBooleanValue("FALSO"), "NÃO");
  });

  test("mantém intactos os valores que não são verdadeiro ou falso", () => {
    assert.equal(displayBooleanValue("OK"), "OK");
    assert.equal(displayBooleanValue("1234"), "1234");
    assert.equal(displayBooleanValue(""), "");
  });

  test("grava TRUE e FALSE na planilha quando a pessoa vê SIM ou NÃO", () => {
    assert.equal(sheetValueFromDisplay("SIM"), "TRUE");
    assert.equal(sheetValueFromDisplay("sim"), "TRUE");
    assert.equal(sheetValueFromDisplay("NÃO"), "FALSE");
    assert.equal(sheetValueFromDisplay("NAO"), "FALSE");
    assert.equal(sheetValueFromDisplay("OK"), "OK");
    assert.equal(sheetValueFromDisplay(""), "");
  });
});
