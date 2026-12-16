import test from "node:test";
import assert from "node:assert/strict";
import { strFromU8, unzipSync } from "fflate";
import { createChatReportExcel } from "./chat-report-export";

test("gera uma planilha Excel válida com cabeçalho, linhas e texto escapado", () => {
  const workbook = createChatReportExcel([
    { cells: ["Pedidos em aberto"], kind: "heading" },
    { cells: [] },
    { cells: ["PEDIDO", "CLIENTE"], kind: "table-header" },
    { cells: ["2036401", "M.J.KRAEMER & FILHOS"], kind: "table-body" },
  ]);
  const files = unzipSync(workbook);
  const sheetFile = files["xl/worksheets/sheet1.xml"];
  const workbookFile = files["xl/workbook.xml"];

  assert.ok(sheetFile);
  assert.ok(workbookFile);
  assert.ok(files["xl/styles.xml"]);
  const sheet = strFromU8(sheetFile);
  assert.match(sheet, /<c r="A3"[^>]*s="1"/);
  assert.match(sheet, /<c r="A4"[^>]*s="3"/);
  assert.match(sheet, /M\.J\.KRAEMER &amp; FILHOS/);
  assert.match(strFromU8(workbookFile), /name="Relatório"/);
});

test("cria colunas além de Z e preserva células vazias", () => {
  const workbook = createChatReportExcel([
    { cells: Array.from({ length: 28 }, (_, index) => `Coluna ${index + 1}`) },
    { cells: ["", "valor"] },
  ]);
  const files = unzipSync(workbook);
  const sheet = strFromU8(files["xl/worksheets/sheet1.xml"]!);

  assert.match(sheet, /r="AB1"/);
  assert.match(sheet, /<c r="A2"[^>]*><is><t xml:space="preserve"><\/t><\/is><\/c>/);
  assert.match(sheet, /r="B2"/);
});
