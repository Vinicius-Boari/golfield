import { describe, it as test } from "node:test";
import assert from "node:assert/strict";
const expect = (actual: string) => ({ toBe: (expected: string) => assert.equal(actual, expected) });
import { nextReportTime } from "./report-schedule";
const base = { frequency: "daily" as const, interval_hours: 1, time_of_day: "09:00", weekday: 1 };
describe("Report schedules", () => {
  test("hourly repeats in one hour", () =>
    expect(nextReportTime({ ...base, frequency: "hourly" }, new Date("2026-12-02T12:00:00Z"))).toBe(
      "2026-12-02T13:00:00.000Z",
    ));
  test("daily uses Brasília time", () =>
    expect(nextReportTime(base, new Date("2026-12-02T11:00:00Z"))).toBe(
      "2026-12-02T12:00:00.000Z",
    ));
  test("weekly uses selected weekday", () =>
    expect(nextReportTime({ ...base, frequency: "weekly" }, new Date("2026-12-02T12:00:00Z"))).toBe(
      "2026-12-07T12:00:00.000Z",
    ));
  test("custom repeats chosen hour interval", () =>
    expect(
      nextReportTime(
        { ...base, frequency: "custom", interval_hours: 6 },
        new Date("2026-12-02T12:00:00Z"),
      ),
    ).toBe("2026-12-02T18:00:00.000Z"));
  test("custom repeats every 15 minutes", () =>
    expect(
      nextReportTime(
        { ...base, frequency: "custom", interval_unit: "minutes", interval_value: 15 },
        new Date("2026-12-02T12:00:00Z"),
      ),
    ).toBe("2026-12-02T12:15:00.000Z"));
  test("custom repeats every 2 days", () =>
    expect(
      nextReportTime(
        { ...base, frequency: "custom", interval_unit: "days", interval_value: 2 },
        new Date("2026-12-02T12:00:00Z"),
      ),
    ).toBe("2026-12-04T12:00:00.000Z"));
  test("custom repeats every 2 weeks", () =>
    expect(
      nextReportTime(
        { ...base, frequency: "custom", interval_unit: "weeks", interval_value: 2 },
        new Date("2026-12-02T12:00:00Z"),
      ),
    ).toBe("2026-12-16T12:00:00.000Z"));
  test("custom repeats every 2 calendar months", () =>
    expect(
      nextReportTime(
        { ...base, frequency: "custom", interval_unit: "months", interval_value: 2 },
        new Date("2026-12-02T12:00:00Z"),
      ),
    ).toBe("2027-02-02T12:00:00.000Z"));
  test("monthly uses chosen day and clips short months", () =>
    expect(
      nextReportTime(
        { ...base, frequency: "monthly", month_day: 31 },
        new Date("2027-02-01T12:00:00Z"),
      ),
    ).toBe("2027-02-28T12:00:00.000Z"));
});
