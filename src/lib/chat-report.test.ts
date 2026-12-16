import test from "node:test";
import assert from "node:assert/strict";
import { formatChatReport } from "./chat-report";

test("converte um bloco CSV em tabela Markdown sem alterar o texto ao redor", () => {
  const result = formatChatReport(
    "Antes\n```csv\nPEDIDO;CLIENTE;DATA DE ENVIO\n2036401;M.J.KRAEMER;01/12/2026\n2087601;RIKELMY;03/12/2026\n```\nDepois",
  );

  assert.equal(
    result,
    "Antes\n\n\n| PEDIDO | CLIENTE | DATA DE ENVIO |\n| --- | --- | --- |\n| 2036401 | M.J.KRAEMER | 01/12/2026 |\n| 2087601 | RIKELMY | 03/12/2026 |\n\n\nDepois",
  );
  assert.doesNotMatch(result, /```csv/);
});

test("respeita ponto e vírgula dentro de campo entre aspas e escapa barras verticais", () => {
  const result = formatChatReport(
    '```csv\nPEDIDO;CLIENTE;OBSERVAÇÃO\n1;"CLIENTE; MATRIZ";A|B\n```',
  );

  assert.match(result, /\| 1 \| CLIENTE; MATRIZ \| A\\\|B \|/);
  assert.doesNotMatch(result, /CLIENTE; MATRIZ \| A\|B/);
});

test("mantém blocos de código que não são CSV e blocos CSV incompletos", () => {
  const javascript = "```js\nconst pedido = '2036401';\n```";
  const incomplete = "```csv\nPEDIDO;CLIENTE\n1;TESTE";

  assert.equal(formatChatReport(javascript), javascript);
  assert.equal(formatChatReport(incomplete), incomplete);
});
