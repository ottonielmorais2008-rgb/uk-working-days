import { describe, expect, it } from "vitest";
import {
  daysInMonth,
  formatDate,
  formatLong,
  fromSerial,
  isLeapYear,
  isWeekend,
  parseIso,
  toIso,
  toSerial,
  weekday,
} from "../src/lib/dates";

const ms = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / 86_400_000;

describe("serial dates", () => {
  it("uses 1 January 1970 as day 0, a Thursday", () => {
    expect(toSerial(1970, 1, 1)).toBe(0);
    expect(weekday(0)).toBe(4);
    expect(toSerial(1969, 12, 31)).toBe(-1);
  });

  it("agrees with Date.UTC for every day from 1900 to 2200", () => {
    let serial = ms(1900, 1, 1);
    for (let y = 1900; y <= 2200; y++) {
      for (let m = 1; m <= 12; m++) {
        for (let d = 1; d <= daysInMonth(y, m); d++, serial++) {
          if (toSerial(y, m, d) !== serial) throw new Error(`toSerial ${y}-${m}-${d}`);
          const back = fromSerial(serial);
          if (back.year !== y || back.month !== m || back.day !== d) throw new Error(`fromSerial ${serial}`);
          if (weekday(serial) !== new Date(serial * 86_400_000).getUTCDay()) throw new Error(`weekday ${y}-${m}-${d}`);
        }
      }
    }
    expect(serial).toBe(ms(2201, 1, 1));
  });

  it("knows some real weekdays", () => {
    expect(formatLong(toSerial(2026, 12, 13)!)).toBe("Sunday 13 December 2026");
    expect(formatLong(toSerial(2026, 12, 25)!)).toBe("Friday 25 December 2026");
    expect(formatLong(toSerial(2000, 1, 1)!)).toBe("Saturday 1 January 2000");
    expect(formatLong(toSerial(2028, 2, 29)!)).toBe("Tuesday 29 February 2028");
  });

  it("detects weekends", () => {
    const saturday = toSerial(2026, 12, 12)!;
    expect([isWeekend(saturday - 1), isWeekend(saturday), isWeekend(saturday + 1), isWeekend(saturday + 2)]).toEqual([false, true, true, false]);
  });
});

describe("leap years", () => {
  it.each([
    [2000, true],
    [1900, false],
    [2100, false],
    [2024, true],
    [2026, false],
    [2028, true],
  ])("%i leap: %s", (year, leap) => {
    expect(isLeapYear(year)).toBe(leap);
    expect(daysInMonth(year, 2)).toBe(leap ? 29 : 28);
  });

  it("accepts 29 February only in a leap year", () => {
    expect(toSerial(2028, 2, 29)).toBeDefined();
    expect(toSerial(2027, 2, 29)).toBeUndefined();
    expect(toSerial(2100, 2, 29)).toBeUndefined();
    expect(toSerial(2028, 3, 1)! - toSerial(2028, 2, 28)!).toBe(2);
    expect(toSerial(2027, 3, 1)! - toSerial(2027, 2, 28)!).toBe(1);
  });
});

describe("invalid dates", () => {
  it.each([
    [2026, 0, 1],
    [2026, 13, 1],
    [2026, 4, 31],
    [2026, 2, 30],
    [2026, 1, 0],
    [2026, 1, 32],
    [2026, 1.5, 1],
    [Number.NaN, 1, 1],
  ])("%s-%s-%s is not a real date", (y, m, d) => {
    expect(toSerial(y, m, d)).toBeUndefined();
  });
});

describe("ISO strings and formatting", () => {
  it("round-trips", () => {
    expect(toIso(toSerial(2026, 3, 9)!)).toBe("2026-03-09");
    expect(parseIso("2026-03-09")).toBe(toSerial(2026, 3, 9));
    expect(toIso(parseIso("2029-12-26")!)).toBe("2029-12-26");
  });

  it.each(["2026-3-9", "2026-02-30", "26-03-09", "2026-03-09T00:00:00Z", "", "2026/03/09", " 2026-03-09"])("rejects %j", (text) => {
    expect(parseIso(text)).toBeUndefined();
  });

  it("formats without a time zone", () => {
    expect(formatDate(toSerial(2026, 3, 9)!)).toBe("9 March 2026");
    expect(formatLong(toSerial(2026, 3, 9)!)).toBe("Monday 9 March 2026");
  });
});
