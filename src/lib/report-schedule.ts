import { z } from "zod";
export const reportSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(100),
  instruction: z.string().trim().min(1).max(20000),
  sheets: z.array(z.string().min(1).max(200)).min(1).max(50),
  frequency: z.enum(["hourly", "daily", "weekly", "monthly", "custom"]),
  interval_hours: z.number().int().min(1).max(8760).default(1),
  interval_value: z.number().int().min(1).max(525600).default(1),
  interval_unit: z.enum(["minutes", "hours", "days", "weeks", "months"]).default("hours"),
  month_day: z.number().int().min(1).max(31).default(1),
  time_of_day: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  weekday: z.number().int().min(0).max(6),
  active: z.boolean(),
});
export type ReportInput = z.infer<typeof reportSchema>;
type Schedule = Pick<ReportInput, "frequency" | "interval_hours" | "time_of_day" | "weekday"> &
  Partial<Pick<ReportInput, "interval_value" | "interval_unit" | "month_day">>;
function addMonths(now: Date, count: number, day: number, hour: number, minute: number) {
  const local = new Date(now.getTime() - 3 * 3600000);
  const month = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + count, 1));
  const last = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
  return Date.UTC(
    month.getUTCFullYear(),
    month.getUTCMonth(),
    Math.min(day, last),
    hour + 3,
    minute,
  );
}
export function nextReportTime(report: Schedule, now = new Date()) {
  const local = new Date(now.getTime() - 3 * 3600000);
  const [hour, minute] = report.time_of_day.split(":").map(Number);
  if (report.frequency === "hourly") return new Date(now.getTime() + 3600000).toISOString();
  if (report.frequency === "custom") {
    const unit = report.interval_unit ?? "hours",
      count = report.interval_value ?? report.interval_hours;
    if (unit === "months")
      return new Date(
        addMonths(now, count, local.getUTCDate(), local.getUTCHours(), local.getUTCMinutes()),
      ).toISOString();
    const units = { minutes: 60000, hours: 3600000, days: 86400000, weeks: 7 * 86400000 };
    return new Date(now.getTime() + count * units[unit]).toISOString();
  }
  if (report.frequency === "monthly") {
    let result = addMonths(now, 0, report.month_day ?? 1, hour, minute);
    if (result <= now.getTime()) result = addMonths(now, 1, report.month_day ?? 1, hour, minute);
    return new Date(result).toISOString();
  }
  let result = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate(),
    hour + 3,
    minute,
  );
  if (report.frequency === "weekly") {
    result += ((report.weekday - local.getUTCDay() + 7) % 7) * 86400000;
    if (result <= now.getTime()) result += 7 * 86400000;
  } else if (result <= now.getTime()) result += 86400000;
  return new Date(result).toISOString();
}
