import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { reportSheetScope } from "./whatsapp-report-scope";
import { readSelectedSheets } from "./chat-sheet-scope";

describe("meses escolhidos em cada relatório automático", () => {
  it("não troca a seleção pelo mês atual", () => {
    assert.deepEqual(reportSheetScope(["OUTUBRO", "NOVEMBRO"], ["OUTUBRO", "NOVEMBRO", "DEZEMBRO"]), ["OUTUBRO", "NOVEMBRO"]);
  });
  it("recusa seleção vazia ou mês ausente, sem relatório parcial", () => {
    assert.throws(() => reportSheetScope([], ["DEZEMBRO"]), /Escolha/);
    assert.throws(() => reportSheetScope(["NOVEMBRO", "DEZEMBRO"], ["DEZEMBRO"]), /não está disponível/);
  });
  it("relê todos e somente os meses escolhidos em cada execução", async () => {
    const selected = reportSheetScope(["OUTUBRO", "NOVEMBRO"], ["OUTUBRO", "NOVEMBRO", "DEZEMBRO"]);
    const calls: string[] = [];
    for (let run = 0; run < 2; run++) await readSelectedSheets(selected, async (title) => { calls.push(title); return title; });
    assert.deepEqual(calls, [...selected, ...selected]);
  });
  it("interrompe a execução se qualquer mês escolhido falhar na leitura", async () => {
    const selected = reportSheetScope(["NOVEMBRO", "DEZEMBRO"], ["NOVEMBRO", "DEZEMBRO"]);
    await assert.rejects(readSelectedSheets(selected, async (title) => {
      if (title === "DEZEMBRO") throw new Error("Falha ao ler dezembro");
      return title;
    }), /Falha ao ler dezembro/);
  });
});