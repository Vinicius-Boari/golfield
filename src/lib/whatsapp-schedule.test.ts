import { describe, it as test } from "node:test";
import assert from "node:assert/strict";
import { buildPhone, formatPhone, nextRunAfter, scheduleSchema } from "./whatsapp-schedule";

const base = {
  name: "João",
  ddd: "11",
  number: "912345678",
  message: "Bom dia!",
  startAt: "2026-12-10T12:00:00.000Z",
  intervalValue: 2,
  intervalUnit: "hours" as const,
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
});
