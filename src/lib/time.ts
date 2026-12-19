import {
  differenceInCalendarDays,
  format,
  startOfMonth,
  endOfMonth,
  subMonths,
  addMonths,
  addDays,
} from "date-fns";
import { formatInTimeZone, fromZonedTime, toZonedTime } from "date-fns-tz";
import { id as localeID } from "date-fns/locale";

export const DEFAULT_TIMEZONE = "Asia/Jakarta";
export const DEFAULT_CURRENCY = "IDR";

export type MonthRange = {
  year: number;
  month: number; // 1-12
  key: string; // YYYY-MM
  label: string; // Desember 2026
  short: string; // Des 2026
  start: Date; // UTC instant of local month start
  end: Date; // UTC instant of local month end
  prevKey: string;
  prevStart: Date;
  prevEnd: Date;
};

function zonedMonthStart(year: number, month: number, timezone: string): Date {
  const mm = String(month).padStart(2, "0");
  return fromZonedTime(`${year}-${mm}-01T00:00:00`, timezone);
}

export function monthRange(year: number, month: number, timezone = DEFAULT_TIMEZONE): MonthRange {
  const start = zonedMonthStart(year, month, timezone);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextStart = zonedMonthStart(nextYear, nextMonth, timezone);
  const end = new Date(nextStart.getTime() - 1);

  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const prevStart = zonedMonthStart(prevYear, prevMonth, timezone);
  const prevEnd = new Date(start.getTime() - 1);

  const ref = new Date(Date.UTC(year, month - 1, 15, 12));
  return {
    year,
    month,
    key: `${year}-${String(month).padStart(2, "0")}`,
    label: formatInTimeZone(ref, timezone, "MMMM yyyy", { locale: localeID }),
    short: formatInTimeZone(ref, timezone, "MMM yyyy", { locale: localeID }),
    start,
    end,
    prevKey: `${prevYear}-${String(prevMonth).padStart(2, "0")}`,
    prevStart,
    prevEnd,
  };
}

export function currentMonth(timezone = DEFAULT_TIMEZONE): MonthRange {
  const now = toZonedTime(new Date(), timezone);
  return monthRange(now.getFullYear(), now.getMonth() + 1, timezone);
}

export function parseMonthKey(key: string, timezone = DEFAULT_TIMEZONE): MonthRange {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  if (!match) return currentMonth(timezone);
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return currentMonth(timezone);
  return monthRange(year, month, timezone);
}

export function shiftMonth(range: MonthRange, delta: number, timezone = DEFAULT_TIMEZONE): MonthRange {
  const ref = new Date(Date.UTC(range.year, range.month - 1 + delta, 15));
  return monthRange(ref.getUTCFullYear(), ref.getUTCMonth() + 1, timezone);
}

export function recentMonths(count: number, timezone = DEFAULT_TIMEZONE): MonthRange[] {
  const current = currentMonth(timezone);
  return Array.from({ length: count }, (_, index) => shiftMonth(current, index - (count - 1), timezone));
}

export function customRange(fromISO: string, toISO: string, timezone = DEFAULT_TIMEZONE) {
  return {
    start: fromZonedTime(`${fromISO}T00:00:00`, timezone),
    end: new Date(fromZonedTime(`${toISO}T00:00:00`, timezone).getTime() + 86_400_000 - 1),
  };
}

export function dayBounds(isoDate: string, timezone = DEFAULT_TIMEZONE) {
  return customRange(isoDate, isoDate, timezone);
}

export function isoDay(value: Date | string | number = new Date(), timezone = DEFAULT_TIMEZONE): string {
  const date = value instanceof Date ? value : new Date(value);
  return formatInTimeZone(date, timezone, "yyyy-MM-dd");
}

export function isoMonth(value: Date | string | number = new Date(), timezone = DEFAULT_TIMEZONE): string {
  const date = value instanceof Date ? value : new Date(value);
  return formatInTimeZone(date, timezone, "yyyy-MM");
}

/** Local wall-clock "YYYY-MM-DDTHH:mm" for form inputs. */
export function localDateTimeInput(value: Date | string | number = new Date(), timezone = DEFAULT_TIMEZONE): string {
  const date = value instanceof Date ? value : new Date(value);
  return formatInTimeZone(date, timezone, "yyyy-MM-dd'T'HH:mm");
}

export function toDateInput(value: Date | string | number = new Date(), timezone = DEFAULT_TIMEZONE): string {
  return isoDay(value, timezone);
}

export function fromLocalInput(input: string, timezone = DEFAULT_TIMEZONE): Date {
  const normalised = input.length === 16 ? `${input}:00` : input;
  return fromZonedTime(normalised, timezone);
}

export function formatDateID(value: Date | string | number, pattern = "dd MMMM yyyy", timezone = DEFAULT_TIMEZONE) {
  const date = value instanceof Date ? value : new Date(value);
  return formatInTimeZone(date, timezone, pattern, { locale: localeID });
}

export function formatShortDateID(value: Date | string | number, timezone = DEFAULT_TIMEZONE) {
  return formatDateID(value, "dd MMM yyyy", timezone);
}

export function formatDateTimeID(value: Date | string | number, timezone = DEFAULT_TIMEZONE) {
  return formatDateID(value, "dd MMM yyyy • HH:mm", timezone);
}

export function formatMonthID(value: Date | string | number, timezone = DEFAULT_TIMEZONE) {
  return formatDateID(value, "MMMM yyyy", timezone);
}

export function daysInMonth(range: MonthRange, timezone = DEFAULT_TIMEZONE): number {
  const local = toZonedTime(range.start, timezone);
  return new Date(Date.UTC(local.getFullYear(), local.getMonth() + 1, 0)).getUTCDate();
}

/** Inclusive UTC bounds for local date strings ("YYYY-MM-DD"). */
export function zonedDateRange(from?: string | null, to?: string | null, timezone = DEFAULT_TIMEZONE) {
  return {
    start: from ? fromZonedTime(`${from}T00:00:00`, timezone) : undefined,
    end: to ? new Date(fromZonedTime(`${to}T00:00:00`, timezone).getTime() + 86_400_000 - 1) : undefined,
  };
}

export function zonedToInstant(value: string, timezone = DEFAULT_TIMEZONE): Date {
  return fromLocalInput(value, timezone);
}

export function lastDayNumber(range: MonthRange, timezone = DEFAULT_TIMEZONE): number {
  const local = toZonedTime(range.end, timezone);
  return local.getDate();
}

export function daysBetween(from: Date | string, to: Date | string): number {
  const a = from instanceof Date ? from : new Date(from);
  const b = to instanceof Date ? to : new Date(to);
  return differenceInCalendarDays(b, a);
}

export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  return isoDay(addDays(new Date(Date.UTC(y, m - 1, d, 12)), days), "UTC");
}

/**
 * Advances a date by a recurrence interval.
 *
 * Month/year steps clamp to the last valid day of the target month, so a bill
 * due on the 31st lands on 28/29 February instead of drifting into March.
 */
export function addFrequency(dateISO: string, frequency: "daily" | "weekly" | "monthly" | "yearly", interval = 1) {
  const [year, month, day] = dateISO.split("-").map(Number);

  if (frequency === "daily" || frequency === "weekly") {
    const days = frequency === "daily" ? interval : interval * 7;
    const base = new Date(Date.UTC(year, month - 1, day + days, 12));
    return base.toISOString().slice(0, 10);
  }

  const monthDelta = frequency === "monthly" ? interval : interval * 12;
  const targetMonthIndex = month - 1 + monthDelta;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalisedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(targetYear, normalisedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDay);
  return `${targetYear}-${String(normalisedMonth + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

export { format, subMonths, addMonths, startOfMonth, endOfMonth, localeID };
