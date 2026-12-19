import { describe, expect, it } from "vitest";

import {
  addFrequency,
  currentMonth,
  daysInMonth,
  fromLocalInput,
  isoDay,
  monthRange,
  parseMonthKey,
  recentMonths,
  shiftMonth,
  zonedDateRange,
} from "@/lib/time";

describe("Asia/Jakarta period boundaries", () => {
  it("starts December 2026 at 17:00 UTC on 30 November", () => {
    const range = monthRange(2026, 12);
    expect(range.start.toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-12-31T16:59:59.999Z");
    expect(range.key).toBe("2026-12");
  });

  it("exposes previous period bounds that do not overlap", () => {
    const range = monthRange(2026, 1);
    expect(range.prevKey).toBe("2025-12");
    expect(range.prevEnd.getTime()).toBe(range.start.getTime() - 1);
  });

  it("shifts across year boundaries", () => {
    const december = monthRange(2026, 12);
    expect(shiftMonth(december, 1).key).toBe("2027-01");
    expect(shiftMonth(december, -1).key).toBe("2026-11");
    expect(shiftMonth(december, -13).key).toBe("2025-11");
  });

  it("counts days per month including leap years", () => {
    expect(daysInMonth(monthRange(2026, 12))).toBe(31);
    expect(daysInMonth(monthRange(2026, 2))).toBe(28);
    expect(daysInMonth(monthRange(2028, 2))).toBe(29);
    expect(daysInMonth(monthRange(2026, 4))).toBe(30);
  });

  it("interprets wall-clock input in Jakarta time", () => {
    // 08:00 WIB on 5 December 2026 == 01:00 UTC.
    expect(fromLocalInput("2026-12-05T08:00").toISOString()).toBe("2026-12-05T01:00:00.000Z");
    // Late-evening Jakarta time still belongs to the same local day.
    expect(isoDay(new Date("2026-12-05T16:30:00.000Z"))).toBe("2026-12-05");
    expect(isoDay(new Date("2026-12-05T17:30:00.000Z"))).toBe("2026-12-06");
  });

  it("builds inclusive date ranges from local days", () => {
    const range = zonedDateRange("2026-12-01", "2026-12-01");
    expect(range.start?.toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(range.end?.toISOString()).toBe("2026-12-01T16:59:59.999Z");
  });

  it("returns the requested number of months ending with the current one", () => {
    const months = recentMonths(3);
    expect(months).toHaveLength(3);
    expect(months[2].key).toBe(currentMonth().key);
    expect(months[0].key < months[1].key).toBe(true);
  });

  it("falls back to the current month for malformed keys", () => {
    expect(parseMonthKey("nonsense").key).toBe(currentMonth().key);
    expect(parseMonthKey("2026-13").key).toBe(currentMonth().key);
    expect(parseMonthKey("2026-03").key).toBe("2026-03");
  });

  it("advances recurrence dates without drift", () => {
    expect(addFrequency("2026-01-31", "monthly", 1)).toBe("2026-02-28");
    expect(addFrequency("2026-12-15", "monthly", 1)).toBe("2027-01-15");
    expect(addFrequency("2026-12-31", "yearly", 1)).toBe("2027-12-31");
    expect(addFrequency("2026-12-30", "weekly", 1)).toBe("2027-01-06");
    expect(addFrequency("2026-12-30", "daily", 2)).toBe("2027-01-01");
  });
});
