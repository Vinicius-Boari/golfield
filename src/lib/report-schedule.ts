import { z } from "zod";
export const reportSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(100),
  instruction: z.string().trim().min(1).max(20000),
  sheets: z.array(z.string().min(1).max(200)).min(1).max(50),
  frequency: z.enum(["hourly", "daily", "weekly", "custom"]),
  interval_hours: z.number().int().min(1).max(8760).default(1),
  time_of_day: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  weekday: z.number().int().min(0).max(6),
  active: z.boolean(),
});
export type ReportInput = z.infer<typeof reportSchema>;
export function nextReportTime(
  report: Pick<ReportInput, "frequency" | "interval_hours" | "time_of_day" | "weekday">,
  now = new Date(),
) {
  if (report.frequency === "hourly" || report.frequency === "custom")
    return new Date(
      now.getTime() + (report.frequency === "hourly" ? 1 : report.interval_hours) * 3600000,
    ).toISOString();
  // Brasília does not observe daylight saving time; all report schedules use UTC-3.
  const local = new Date(now.getTime() - 3 * 3600000);
  const [hour, minute] = report.time_of_day.split(":").map(Number);
  let result = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate(),
    hour + 3,
    minute,
  );
  if (report.frequency === "weekly") {
    const delta = (report.weekday - local.getUTCDay() + 7) % 7;
    result += delta * 86400000;
    if (result <= now.getTime()) result += 7 * 86400000;
  } else if (result <= now.getTime()) result += 86400000;
  return new Date(result).toISOString();
}
