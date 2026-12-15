import { describe, it as test } from "node:test";
import assert from "node:assert/strict";
import {
  buildPhone,
  currentMonthSheet,
  formatAutomaticMessage,
  formatPhone,
  nextRunAfter,
  scheduleSchema,
  singleLineText,
} from "./whatsapp-schedule";

const base = {
  name: "João",
  ddd: "11",
  number: "912345678",
  message: "Bom dia!",
  startAt: "2026-12-10T12:00:00.000Z",
  intervalValue: 2,
  intervalUnit: "hours" as const,
  weekdays: [0, 1, 2, 3, 4, 5, 6],
  active: true,
};

describe("Mensagens programadas de WhatsApp", () => {
  test("o número sempre usa o código do Brasil +55 com DDD e número", () => {
    assert.equal(buildPhone("11", "912345678"), "5511912345678");
    assert.equal(formatPhone("11", "912345678"), "+55 (11) 91234-5678");
  });
  test("recusa DDD ou número inválidos", () => {
    assert.equal(scheduleSchema.safeParse(base).success, true);
    assert.equal(scheduleSchema.safeParse({ ...base, ddd: "1" }).success, false);
    assert.equal(scheduleSchema.safeParse({ ...base, number: "1234" }).success, false);
    assert.equal(scheduleSchema.safeParse({ ...base, number: "5511912345678" }).success, false);
  });
  test("aceita segundos, minutos, horas e dias, com mínimo de 60 segundos", () => {
    for (const intervalUnit of ["minutes", "hours", "days"] as const)
      assert.equal(scheduleSchema.safeParse({ ...base, intervalValue: 1, intervalUnit }).success, true);
    assert.equal(scheduleSchema.safeParse({ ...base, intervalValue: 90, intervalUnit: "seconds" }).success, true);
    assert.equal(scheduleSchema.safeParse({ ...base, intervalValue: 30, intervalUnit: "seconds" }).success, false);
  });
  test("o primeiro envio acontece no horário programado", () => {
    const start = new Date("2026-12-10T12:00:00Z");
    assert.equal(nextRunAfter(start, 2, "hours", new Date("2026-12-10T09:00:00Z")).toISOString(), start.toISOString());
  });
  test("depois repete a cada intervalo, sem acumular envios perdidos", () => {
    const start = new Date("2026-12-10T12:00:00Z");
    assert.equal(nextRunAfter(start, 2, "hours", new Date("2026-12-10T12:00:00Z")).toISOString(), "2026-12-10T14:00:00.000Z");
    assert.equal(nextRunAfter(start, 2, "hours", new Date("2026-12-10T19:30:00Z")).toISOString(), "2026-12-10T20:00:00.000Z");
    assert.equal(nextRunAfter(start, 1, "days", new Date("2026-12-12T12:00:01Z")).toISOString(), "2026-12-13T12:00:00.000Z");
  });
  test("envia somente nos dias da semana escolhidos", () => {
    // 10/12/2026 é quinta-feira; 09:00 no Brasil = 12:00 UTC.
    const start = new Date("2026-12-10T12:00:00Z");
    const weekdaysOnly = [1, 2, 3, 4, 5];
    // sexta 09:00 -> próximo envio diário pula sábado e domingo e cai na segunda.
    assert.equal(
      nextRunAfter(start, 1, "days", new Date("2026-12-11T12:00:00Z"), weekdaysOnly).toISOString(),
      "2026-12-14T12:00:00.000Z",
    );
    // segunda, quarta e sábado: depois de quinta vem sábado.
    assert.equal(
      nextRunAfter(start, 1, "days", new Date("2026-12-10T12:00:00Z"), [1, 3, 6]).toISOString(),
      "2026-12-12T12:00:00.000Z",
    );
    // primeiro envio marcado para um dia não escolhido espera o próximo dia permitido.
    assert.equal(
      nextRunAfter(start, 1, "days", new Date("2026-12-09T00:00:00Z"), [1]).toISOString(),
      "2026-12-14T12:00:00.000Z",
    );
  });
  test("o dia da semana vale pelo horário do Brasil", () => {
    // sexta 22:00 no Brasil já é sábado em UTC, mas ainda conta como sexta.
    const start = new Date("2026-12-12T01:00:00Z");
    assert.equal(nextRunAfter(start, 1, "hours", new Date("2026-12-11T00:00:00Z"), [5]).toISOString(), start.toISOString());
    // a cada hora, só de sexta: depois das 23:00 de sexta volta na sexta seguinte à 00:00 do Brasil.
    assert.equal(
      nextRunAfter(start, 1, "hours", new Date("2026-12-12T02:30:00Z"), [5]).toISOString(),
      "2026-12-18T03:00:00.000Z",
    );
  });
  test("exige pelo menos um dia da semana", () => {
    assert.equal(scheduleSchema.safeParse({ ...base, weekdays: [] }).success, false);
    assert.equal(scheduleSchema.safeParse({ ...base, weekdays: [1, 3, 6] }).success, true);
  });
  test("formata toda mensagem automática com cabeçalho em negrito na primeira linha", () => {
    assert.equal(
      formatAutomaticMessage("Não esqueça de conferir os pedidos"),
      "*Mensagem Automatica:*\nNão esqueça de conferir os pedidos",
    );
    assert.equal(
      formatAutomaticMessage("*Mensagem Automatica:*\nJá formatada"),
      "*Mensagem Automatica:*\nJá formatada",
    );
  });
  test("respeita o horário de funcionamento nos envios repetidos", () => {
    // 10/12/2026 é quinta; 09:00 BRT = 12:00 UTC. Janela 08:00 às 18:00 BRT (11:00 às 21:00 UTC).
    const start = new Date("2026-12-10T12:00:00Z");
    const window = { start: "08:00", end: "18:00" };
    // 17:00 BRT (20:00 UTC): próximo de 2h seria 19:00 BRT (fora) -> pula para sexta 08:00 BRT (11:00 UTC).
    assert.equal(
      nextRunAfter(start, 2, "hours", new Date("2026-12-10T20:00:00Z"), [1, 2, 3, 4, 5], window).toISOString(),
      "2026-12-11T11:00:00.000Z",
    );
    // Na sexta às 08:00 BRT (11:00 UTC), o próximo sai às 10:00 BRT (13:00 UTC).
    assert.equal(
      nextRunAfter(start, 2, "hours", new Date("2026-12-11T11:00:00Z"), [1, 2, 3, 4, 5], window).toISOString(),
      "2026-12-11T13:00:00.000Z",
    );
    // Sexta às 18:00 BRT (21:00 UTC), só seg-sex -> pula fim de semana e volta segunda 08:00 BRT (11:00 UTC).
    assert.equal(
      nextRunAfter(start, 2, "hours", new Date("2026-12-11T21:00:00Z"), [1, 2, 3, 4, 5], window).toISOString(),
      "2026-12-14T11:00:00.000Z",
    );
    // Primeiro envio marcado antes das 08:00 BRT (06:00 BRT = 09:00 UTC) espera até 08:00 BRT (11:00 UTC).
    assert.equal(
      nextRunAfter(
        new Date("2026-12-10T09:00:00Z"),
        1,
        "hours",
        new Date("2026-12-10T08:00:00Z"),
        [0, 1, 2, 3, 4, 5, 6],
        window,
      ).toISOString(),
      "2026-12-10T11:00:00.000Z",
    );
  });
  test("aceita mensagem fixa ou contexto para a IA, com mínimo de 15 minutos para a IA", () => {
    assert.equal(scheduleSchema.parse(base).mode, "fixed");
    assert.equal(scheduleSchema.safeParse({ ...base, mode: "ai", selectedSheets: ["DEZEMBRO"] }).success, true);
    assert.equal(scheduleSchema.safeParse({ ...base, mode: "ai", selectedSheets: ["DEZEMBRO"], intervalValue: 15, intervalUnit: "minutes" }).success, true);
    assert.equal(scheduleSchema.safeParse({ ...base, mode: "ai", intervalValue: 5, intervalUnit: "minutes" }).success, false);
    assert.equal(scheduleSchema.safeParse({ ...base, mode: "fixed", intervalValue: 5, intervalUnit: "minutes" }).success, true);
  });
  test("o relatório da IA não depende de meses escolhidos: usa sempre o mês mais recente", () => {
    assert.equal(scheduleSchema.safeParse({ ...base, mode: "ai", selectedSheets: [] }).success, true);
    assert.deepEqual(scheduleSchema.parse({ ...base, mode: "ai", selectedSheets: ["NOVEMBRO", "DEZEMBRO", "NOVEMBRO"] }).selectedSheets, ["NOVEMBRO", "DEZEMBRO"]);
    assert.equal(scheduleSchema.safeParse({ ...base, mode: "fixed", selectedSheets: [] }).success, true);
  });
  test("a IA consulta a aba do mês atual pelo horário do Brasil", () => {
    const tabs = ["PEDIDOS ANTIGOS", "MARÇO", "NOVEMBRO", "DEZEMBRO"];
    assert.equal(currentMonthSheet(tabs, new Date("2026-12-11T12:00:00Z")), "DEZEMBRO");
    assert.equal(currentMonthSheet(tabs, new Date("2027-03-10T12:00:00Z")), "MARÇO");
    // 01/12 às 01:00 UTC ainda é 30/11 no Brasil.
    assert.equal(currentMonthSheet(tabs, new Date("2026-12-01T01:00:00Z")), "NOVEMBRO");
    assert.equal(currentMonthSheet(tabs, new Date("2027-01-10T12:00:00Z")), null);
  });
  test("o relatório vira uma linha só quando o WhatsApp exige texto aprovado", () => {
    assert.equal(singleLineText("*Resumo*\n\nTotal: 42\n  Entregues:\t25 "), "*Resumo* | Total: 42 | Entregues: 25");
    assert.equal(singleLineText("a".repeat(1000)).length, 900);
  });
  test("valida horário de funcionamento (início antes do término)", () => {
    assert.equal(scheduleSchema.safeParse({ ...base, windowStart: "08:00", windowEnd: "18:00" }).success, true);
    assert.equal(scheduleSchema.safeParse({ ...base, windowStart: null, windowEnd: null }).success, true);
    assert.equal(scheduleSchema.safeParse({ ...base, windowStart: "18:00", windowEnd: "08:00" }).success, false);
    assert.equal(scheduleSchema.safeParse({ ...base, windowStart: "08:00", windowEnd: "08:00" }).success, false);
    assert.equal(scheduleSchema.safeParse({ ...base, windowStart: "08:00", windowEnd: null }).success, false);
  });
});
