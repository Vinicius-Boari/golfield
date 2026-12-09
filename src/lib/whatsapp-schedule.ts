// Shared rules for scheduled WhatsApp messages: phone format, interval limits and next send time.
import { z } from "zod";

export const INTERVAL_UNITS = ["seconds", "minutes", "hours", "days"] as const;
export type IntervalUnit = (typeof INTERVAL_UNITS)[number];

const UNIT_MS: Record<IntervalUnit, number> = {
  seconds: 1_000,
  minutes: 60_000,
  hours: 3_600_000,
  days: 86_400_000,
};

export const UNIT_LABELS: Record<IntervalUnit, string> = {
  seconds: "segundos",
  minutes: "minutos",
  hours: "horas",
  days: "dias",
};

/** The scheduler checks once per minute, so shorter intervals cannot be honoured. */
export const MIN_INTERVAL_MS = 60_000;

export function intervalMs(value: number, unit: IntervalUnit) {
  return value * UNIT_MS[unit];
}

/** Country code is always Brazil (+55). */
export function buildPhone(ddd: string, number: string) {
  return `55${ddd}${number}`;
}

export function formatPhone(ddd: string, number: string) {
  const split = number.length - 4;
  return `+55 (${ddd}) ${number.slice(0, split)}-${number.slice(split)}`;
}

/** Next send strictly after `now`, staying on the grid start + n × interval (missed sends are skipped, never bunched). */
export function nextRunAfter(startAt: Date, value: number, unit: IntervalUnit, now: Date) {
  const start = startAt.getTime();
  if (start > now.getTime()) return new Date(start);
  const step = intervalMs(value, unit);
  const elapsed = Math.floor((now.getTime() - start) / step) + 1;
  return new Date(start + elapsed * step);
}

export const scheduleSchema = z
  .object({
    name: z.string().trim().min(1, "Informe o nome.").max(100),
    ddd: z.string().regex(/^[1-9]\d$/, "O DDD deve ter 2 números."),
    number: z.string().regex(/^\d{8,9}$/, "O número deve ter 8 ou 9 dígitos, sem DDD."),
    message: z.string().trim().min(1, "Escreva a mensagem.").max(1000),
    startAt: z.string().datetime({ message: "Informe a data e o horário do primeiro envio." }),
    intervalValue: z.number().int("Use um número inteiro.").min(1, "O intervalo deve ser maior que zero.").max(100_000),
    intervalUnit: z.enum(INTERVAL_UNITS),
    active: z.boolean(),
  })
  .refine((v) => intervalMs(v.intervalValue, v.intervalUnit) >= MIN_INTERVAL_MS, {
    message: "O menor intervalo possível é de 60 segundos (1 minuto).",
    path: ["intervalValue"],
  });
export type ScheduleInput = z.infer<typeof scheduleSchema>;
