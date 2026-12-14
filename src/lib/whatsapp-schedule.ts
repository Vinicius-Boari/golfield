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

export const AUTOMATIC_MESSAGE_HEADER = "Mensagem Automatica:";

/** Formats every outgoing WhatsApp message with the bold header on the first line. */
export function formatAutomaticMessage(message: string) {
  const body = message.trim();
  const prefix = `*${AUTOMATIC_MESSAGE_HEADER}*`;
  return body.startsWith(`${prefix}\n`) ? body : `${prefix}\n${body}`;
}

export const SCHEDULE_MODES = ["fixed", "ai"] as const;
export type ScheduleMode = (typeof SCHEDULE_MODES)[number];
/** Each AI message spends the connected ChatGPT plan, so it cannot repeat faster than this. */
export const AI_MIN_INTERVAL_MS = 15 * 60_000;

export const BRAZIL_MONTHS = [
  "JANEIRO",
  "FEVEREIRO",
  "MARÇO",
  "ABRIL",
  "MAIO",
  "JUNHO",
  "JULHO",
  "AGOSTO",
  "SETEMBRO",
  "OUTUBRO",
  "NOVEMBRO",
  "DEZEMBRO",
];

function plain(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
}

export function brazilMonth(now: Date) {
  return new Date(now.getTime() + BRAZIL_OFFSET_MS).getUTCMonth();
}

/** The tab the AI reads: the one named after the current month in Brazil (the newest when repeated). */
export function currentMonthSheet(titles: readonly string[], now: Date) {
  const month = plain(BRAZIL_MONTHS[brazilMonth(now)] ?? "");
  return titles.filter((title) => plain(title).includes(month)).at(-1) ?? null;
}

/** WhatsApp only accepts a single line, without tabs or long gaps, inside an approved message. */
export function singleLineText(text: string, max = 900) {
  const line = text
    .split(/\r?\n/)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" | ");
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}

/** 0 = domingo … 6 = sábado. */
export const ALL_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];
/** Shown Monday first. */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

// Weekdays are counted in Brazil's official time (UTC-3, no daylight saving), wherever the server runs.
const BRAZIL_OFFSET_MS = -3 * 3_600_000;
const DAY_MS = 86_400_000;
const TIME_OF_DAY_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export type OperatingWindow = { start: string; end: string };

function timeOfDayMs(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return ((h ?? 0) * 60 + (m ?? 0)) * 60_000;
}

function brazilDayIndex(ms: number) {
  return Math.floor((ms + BRAZIL_OFFSET_MS) / DAY_MS);
}

function brazilDayOrigin(dayIndex: number) {
  return dayIndex * DAY_MS - BRAZIL_OFFSET_MS;
}

export function describeWindow(start: string | null | undefined, end: string | null | undefined) {
  return start && end ? `das ${start} às ${end}` : null;
}

export function brazilWeekday(date: Date) {
  return new Date(date.getTime() + BRAZIL_OFFSET_MS).getUTCDay();
}

export function describeWeekdays(weekdays: number[]) {
  const days = WEEKDAY_ORDER.filter((d) => weekdays.includes(d));
  if (days.length === 7) return "todos os dias";
  if (days.join() === "1,2,3,4,5") return "segunda a sexta";
  return days.map((d) => WEEKDAY_LABELS[d]).join(", ");
}

/**
 * Next send on the grid start + n × interval: the start itself while it is still ahead, otherwise strictly
 * after `now` (missed sends are skipped, never bunched). Only days in `weekdays` and times inside `window` count.
 */
export function nextRunAfter(
  startAt: Date,
  value: number,
  unit: IntervalUnit,
  now: Date,
  weekdays: number[] = ALL_WEEKDAYS,
  window?: OperatingWindow | null,
) {
  const start = startAt.getTime();
  const step = intervalMs(value, unit);
  let from = start > now.getTime() ? start : now.getTime() + 1;
  if (window) {
    const startMs = timeOfDayMs(window.start);
    const endMs = timeOfDayMs(window.end);
    if (step < DAY_MS) {
      const firstDay = brazilDayIndex(from);
      const startDay = brazilDayIndex(start);
      for (let offset = 0; offset < 8; offset++) {
        const day = firstDay + offset;
        const origin = brazilDayOrigin(day);
        if (!weekdays.includes(brazilWeekday(new Date(origin)))) continue;
        const winStart = origin + startMs;
        const winEnd = origin + endMs;
        const anchor = day === startDay && start >= winStart && start <= winEnd ? start : winStart;
        const earliest = Math.max(from, anchor);
        if (earliest > winEnd) continue;
        const candidate = anchor + Math.ceil((earliest - anchor) / step) * step;
        if (candidate <= winEnd) return new Date(candidate);
      }
      return new Date(brazilDayOrigin(firstDay + 1) + startMs);
    }
    const base = start + Math.ceil((from - start) / step) * step;
    let day = brazilDayIndex(base);
    let tod = base + BRAZIL_OFFSET_MS - day * DAY_MS;
    if (tod < startMs) tod = startMs;
    else if (tod > endMs) {
      day += 1;
      tod = startMs;
    }
    for (let offset = 0; offset < 8; offset++) {
      const origin = brazilDayOrigin(day + offset);
      if (!weekdays.includes(brazilWeekday(new Date(origin)))) continue;
      const candidate = origin + tod;
      if (candidate >= from) return new Date(candidate);
    }
    return new Date(brazilDayOrigin(day) + tod);
  }
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = start + Math.ceil((from - start) / step) * step;
    if (weekdays.includes(brazilWeekday(new Date(candidate)))) return new Date(candidate);
    // Skip to the first moment of the next day in Brazil and look again.
    from = brazilDayOrigin(brazilDayIndex(candidate) + 1);
  }
  return new Date(from);
}

/**
 * Last moment a planned send is still worth delivering: the end of that day's operating window,
 * or the end of the day in Brazil when there is none. Later than this the day's message is not sent.
 */
export function occurrenceDeadline(scheduledFor: Date, window?: OperatingWindow | null) {
  const at = scheduledFor.getTime();
  const origin = brazilDayOrigin(brazilDayIndex(at));
  const endOfDay = origin + DAY_MS - 1;
  if (!window) return new Date(endOfDay);
  const windowEnd = origin + timeOfDayMs(window.end);
  return new Date(windowEnd >= at ? Math.min(windowEnd, endOfDay) : endOfDay);
}

export const scheduleSchema = z
  .object({
    mode: z.enum(SCHEDULE_MODES).default("fixed"),
    selectedSheets: z.array(z.string().min(1).max(200)).max(24).default([])
      .transform((titles) => [...new Set(titles)]),
    name: z.string().trim().min(1, "Informe o nome.").max(100),
    ddd: z.string().regex(/^[1-9]\d$/, "O DDD deve ter 2 números."),
    number: z.string().regex(/^\d{8,9}$/, "O número deve ter 8 ou 9 dígitos, sem DDD."),
    message: z.string().trim().min(1, "Escreva a mensagem.").max(1000),
    startAt: z.string().datetime({ message: "Informe a data e o horário do primeiro envio." }),
    intervalValue: z
      .number()
      .int("Use um número inteiro.")
      .min(1, "O intervalo deve ser maior que zero.")
      .max(100_000),
    intervalUnit: z.enum(INTERVAL_UNITS),
    weekdays: z
      .array(z.number().int().min(0).max(6))
      .min(1, "Escolha pelo menos um dia da semana.")
      .max(7)
      .transform((days) => [...new Set(days)].sort()),
    windowStart: z
      .string()
      .regex(TIME_OF_DAY_RE, "Informe o horário de início.")
      .nullable()
      .optional(),
    windowEnd: z
      .string()
      .regex(TIME_OF_DAY_RE, "Informe o horário de término.")
      .nullable()
      .optional(),
    active: z.boolean(),
  })
  .refine((v) => intervalMs(v.intervalValue, v.intervalUnit) >= MIN_INTERVAL_MS, {
    message: "O menor intervalo possível é de 60 segundos (1 minuto).",
    path: ["intervalValue"],
  })
  .refine(
    (v) => v.mode !== "ai" || intervalMs(v.intervalValue, v.intervalUnit) >= AI_MIN_INTERVAL_MS,
    {
      message: "Com a IA, o menor intervalo possível é de 15 minutos.",
      path: ["intervalValue"],
    },
  )
  .superRefine((v, ctx) => {
    if (v.mode === "ai" && !v.selectedSheets.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Escolha pelo menos um mês para o relatório da IA.", path: ["selectedSheets"] });
    }
    const hasStart = !!v.windowStart;
    const hasEnd = !!v.windowEnd;
    if (hasStart !== hasEnd) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Informe o horário de início e o de término.",
        path: [hasStart ? "windowEnd" : "windowStart"],
      });
    } else if (v.windowStart && v.windowEnd && v.windowStart >= v.windowEnd) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "O horário de término deve ser depois do horário de início.",
        path: ["windowEnd"],
      });
    }
  });
export type ScheduleInput = z.infer<typeof scheduleSchema>;
