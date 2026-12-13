import { describe, expect, it } from "vitest";
import { toSerial, type Serial } from "../src/lib/dates";
import { addWorkingDays, checkCoverage, countWorkingDays, MAX_WORKING_DAYS, type HolidayCalendar } from "../src/lib/workingdays";
import type { Nation } from "../src/lib/holidays";
import { calendar, holidays } from "./helpers";

const d = (y: number, m: number, day: number) => toSerial(y, m, day)!;
const NONE: HolidayCalendar = new Map();
const both = { includeStart: true, includeEnd: true };

describe("countWorkingDays without holidays", () => {
  it("counts a Monday to Friday week as 5, both ends included", () => {
    const r = countWorkingDays({ start: d(2026, 12, 7), end: d(2026, 12, 11), ...both }, NONE);
    expect(r.workingDays).toBe(5);
    expect(r.calendarDays).toBe(5);
    expect(r.weekendDays).toBe(0);
  });

  it("skips Saturdays and Sundays", () => {
    const r = countWorkingDays({ start: d(2026, 12, 7), end: d(2026, 12, 14), ...both }, NONE);
    expect(r).toMatchObject({ workingDays: 6, weekendDays: 2, calendarDays: 8 });
  });

  it("counts the same working day once when start and end are the same day", () => {
    expect(countWorkingDays({ start: d(2026, 12, 7), end: d(2026, 12, 7), ...both }, NONE).workingDays).toBe(1);
  });

  it("counts a weekend day as 0", () => {
    expect(countWorkingDays({ start: d(2026, 12, 12), end: d(2026, 12, 12), ...both }, NONE).workingDays).toBe(0);
  });

  describe("inclusive versus exclusive ends", () => {
    const start = d(2026, 12, 7);
    const end = d(2026, 12, 11);
    it.each([
      [true, true, 5],
      [false, true, 4],
      [true, false, 4],
      [false, false, 3],
    ])("start counted %s, end counted %s → %i", (includeStart, includeEnd, expected) => {
      expect(countWorkingDays({ start, end, includeStart, includeEnd }, NONE).workingDays).toBe(expected);
    });

    it("reports the first and last day actually counted", () => {
      const r = countWorkingDays({ start, end, includeStart: false, includeEnd: false }, NONE);
      expect(r.counted).toEqual({ from: d(2026, 12, 8), to: d(2026, 12, 10) });
    });

    it("is empty when the same day has one end excluded, or both", () => {
      for (const [includeStart, includeEnd] of [[true, false], [false, true], [false, false]]) {
        const r = countWorkingDays({ start, end: start, includeStart, includeEnd }, NONE);
        expect(r.workingDays).toBe(0);
        expect(r.calendarDays).toBe(0);
        expect(r.counted).toBeUndefined();
      }
    });

    it("is empty for consecutive days with both ends excluded", () => {
      expect(countWorkingDays({ start, end: start + 1, includeStart: false, includeEnd: false }, NONE).workingDays).toBe(0);
    });
  });

  it("counts correctly across a year end and a leap day", () => {
    expect(countWorkingDays({ start: d(2027, 12, 31), end: d(2028, 1, 4), ...both }, NONE).workingDays).toBe(3);
    expect(countWorkingDays({ start: d(2028, 2, 28), end: d(2028, 3, 1), ...both }, NONE).workingDays).toBe(3);
    expect(countWorkingDays({ start: d(2027, 2, 26), end: d(2027, 3, 1), ...both }, NONE).workingDays).toBe(2);
  });

  it("counts a whole non-leap year as 261 weekdays", () => {
    expect(countWorkingDays({ start: d(2026, 1, 1), end: d(2026, 12, 31), ...both }, NONE).workingDays).toBe(261);
  });
});

describe("bank holidays in the real GOV.UK data", () => {
  it("England and Wales, 21 to 31 December 2026: Christmas Day and the substitute Boxing Day are excluded", () => {
    const r = countWorkingDays({ start: d(2026, 12, 21), end: d(2026, 12, 31), ...both }, calendar("england-and-wales"));
    expect(r.workingDays).toBe(7);
    expect(r.holidays.map((h) => [h.date, h.title, h.notes])).toEqual([
      ["2026-12-25", "Christmas Day", ""],
      ["2026-12-28", "Boxing Day", "Substitute day"],
    ]);
    expect(r.weekendDays).toBe(2);
    expect(r.calendarDays).toBe(11);
  });

  it("does not list a holiday that falls on a weekend, and does not take a day off twice", () => {
    // Boxing Day 2026 is a Saturday: only the substitute Monday is in the data.
    const r = countWorkingDays({ start: d(2026, 12, 26), end: d(2026, 12, 27), ...both }, calendar("england-and-wales"));
    expect(r).toMatchObject({ workingDays: 0, weekendDays: 2 });
    expect(r.holidays).toEqual([]);
  });

  it("the substitute days after a weekend Christmas (2027) are excluded", () => {
    const eng = countWorkingDays({ start: d(2027, 12, 23), end: d(2028, 1, 4), ...both }, calendar("england-and-wales"));
    expect(eng.workingDays).toBe(6);
    expect(eng.holidays.map((h) => h.date)).toEqual(["2027-12-27", "2027-12-28", "2028-01-03"]);
    const sco = countWorkingDays({ start: d(2027, 12, 23), end: d(2028, 1, 4), ...both }, calendar("scotland"));
    expect(sco.workingDays).toBe(5);
    expect(sco.holidays.map((h) => h.date)).toEqual(["2027-12-27", "2027-12-28", "2028-01-03", "2028-01-04"]);
  });

  it("Easter 2026: Good Friday everywhere, Easter Monday not in Scotland", () => {
    const range = { start: d(2026, 3, 30), end: d(2026, 4, 10), ...both };
    expect(countWorkingDays(range, calendar("england-and-wales")).workingDays).toBe(8);
    expect(countWorkingDays(range, calendar("northern-ireland")).workingDays).toBe(8);
    expect(countWorkingDays(range, calendar("scotland")).workingDays).toBe(9);
  });

  it("holidays only one nation has", () => {
    const stPatrick = { start: d(2026, 3, 16), end: d(2026, 3, 20), ...both };
    expect(countWorkingDays(stPatrick, calendar("northern-ireland")).workingDays).toBe(4);
    expect(countWorkingDays(stPatrick, calendar("england-and-wales")).workingDays).toBe(5);
    const worldCup = { start: d(2026, 6, 15), end: d(2026, 6, 19), ...both };
    expect(countWorkingDays(worldCup, calendar("scotland")).workingDays).toBe(4);
    expect(countWorkingDays(worldCup, calendar("scotland")).holidays[0].title).toBe("World Cup bank holiday");
    expect(countWorkingDays(worldCup, calendar("england-and-wales")).workingDays).toBe(5);
    const boyne = { start: d(2026, 7, 13), end: d(2026, 7, 17), ...both };
    expect(countWorkingDays(boyne, calendar("northern-ireland")).workingDays).toBe(4);
    expect(countWorkingDays(boyne, calendar("england-and-wales")).workingDays).toBe(5);
    const andrew = { start: d(2026, 11, 30), end: d(2026, 11, 30), ...both };
    expect(countWorkingDays(andrew, calendar("scotland")).workingDays).toBe(0);
    expect(countWorkingDays(andrew, calendar("england-and-wales")).workingDays).toBe(1);
  });

  it("a holiday on the start or end date is excluded only if that end is counted", () => {
    const cal = calendar("england-and-wales");
    const xmas = d(2026, 12, 25);
    expect(countWorkingDays({ start: d(2026, 12, 24), end: xmas, ...both }, cal).workingDays).toBe(1);
    expect(countWorkingDays({ start: d(2026, 12, 24), end: xmas, includeStart: true, includeEnd: false }, cal).workingDays).toBe(1);
    expect(countWorkingDays({ start: xmas, end: d(2026, 12, 29), ...both }, cal).workingDays).toBe(1);
    expect(countWorkingDays({ start: xmas, end: d(2026, 12, 29), ...both }, cal).holidays).toHaveLength(2);
    expect(countWorkingDays({ start: xmas, end: d(2026, 12, 29), includeStart: false, includeEnd: true }, cal).holidays.map((h) => h.date)).toEqual(["2026-12-28"]);
  });

  it("every nation, every year in the data: 2021 to 2029 has between 7 and 12 weekday holidays", () => {
    for (const nation of ["england-and-wales", "scotland", "northern-ireland"] as Nation[]) {
      for (let year = 2021; year <= 2029; year++) {
        const r = countWorkingDays({ start: d(year, 1, 1), end: d(year, 12, 31), ...both }, calendar(nation));
        expect(r.holidays.length, `${nation} ${year}`).toBeGreaterThanOrEqual(7);
        expect(r.holidays.length, `${nation} ${year}`).toBeLessThanOrEqual(12);
        expect(r.workingDays + r.holidays.length + r.weekendDays).toBe(r.calendarDays);
      }
    }
  });

  it("matches an independent day-by-day reference for 3,000 random ranges in all three nations", () => {
    let seed = 12345;
    const rand = (n: number) => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return Math.floor((seed / 4294967296) * n);
    };
    const first = d(2021, 1, 1);
    const span = d(2029, 12, 31) - first;
    const nations: Nation[] = ["england-and-wales", "scotland", "northern-ireland"];
    for (let i = 0; i < 3000; i++) {
      const nation = nations[i % 3];
      const a = first + rand(span);
      const b = a + rand(400);
      const includeStart = rand(2) === 1;
      const includeEnd = rand(2) === 1;
      const dates = new Set(holidays.nations[nation].map((h) => h.date));
      let expected = 0;
      for (let t = a; t <= b; t++) {
        if ((t === a && !includeStart) || (t === b && !includeEnd)) continue;
        const date = new Date(t * 86_400_000);
        const dow = date.getUTCDay();
        if (dow !== 0 && dow !== 6 && !dates.has(date.toISOString().slice(0, 10))) expected++;
      }
      expect(countWorkingDays({ start: a, end: b, includeStart, includeEnd }, calendar(nation)).workingDays).toBe(expected);
    }
  });
});

describe("addWorkingDays", () => {
  const ewCal = calendar("england-and-wales");

  it("day 1 is the first working day after the start date", () => {
    expect(addWorkingDays({ start: d(2026, 12, 7), days: 1 }, NONE).result).toBe(d(2026, 12, 8));
    expect(addWorkingDays({ start: d(2026, 12, 7), days: 5 }, NONE).result).toBe(d(2026, 12, 14));
  });

  it("starting on a Friday or a weekend, the next working day is Monday", () => {
    expect(addWorkingDays({ start: d(2026, 12, 4), days: 1 }, NONE).result).toBe(d(2026, 12, 7));
    expect(addWorkingDays({ start: d(2026, 12, 5), days: 1 }, NONE).result).toBe(d(2026, 12, 7));
    expect(addWorkingDays({ start: d(2026, 12, 6), days: 1 }, NONE).result).toBe(d(2026, 12, 7));
  });

  it("skips Christmas Day and the substitute Boxing Day in England and Wales", () => {
    expect(addWorkingDays({ start: d(2026, 12, 24), days: 1 }, ewCal).result).toBe(d(2026, 12, 29));
    expect(addWorkingDays({ start: d(2026, 12, 24), days: 3 }, ewCal).result).toBe(d(2026, 12, 31));
    expect(addWorkingDays({ start: d(2026, 12, 24), days: 4 }, ewCal).result).toBe(d(2027, 1, 4));
  });

  it("starting on a bank holiday, the start date itself is not counted", () => {
    expect(addWorkingDays({ start: d(2026, 12, 25), days: 1 }, ewCal).result).toBe(d(2026, 12, 29));
  });

  it("differs by nation", () => {
    const start = d(2026, 6, 12);
    expect(addWorkingDays({ start, days: 1 }, calendar("england-and-wales")).result).toBe(d(2026, 6, 15));
    expect(addWorkingDays({ start, days: 1 }, calendar("scotland")).result).toBe(d(2026, 6, 16));
  });

  it("reports the days and holidays it skipped", () => {
    const r = addWorkingDays({ start: d(2026, 12, 24), days: 4 }, ewCal);
    expect(r.holidays.map((h) => h.date)).toEqual(["2026-12-25", "2026-12-28", "2027-01-01"]);
    expect(r).toMatchObject({ workingDays: 4, weekendDays: 4, calendarDays: 11 });
  });

  it("agrees with countWorkingDays: counting from start (excluded) to the result (included) gives N", () => {
    for (const nation of ["england-and-wales", "scotland", "northern-ireland"] as Nation[]) {
      for (const days of [1, 2, 5, 10, 20, 63, 250, 1000]) {
        for (const start of [d(2026, 12, 18), d(2027, 3, 25), d(2028, 12, 22), d(2022, 4, 14)]) {
          const r = addWorkingDays({ start, days }, calendar(nation));
          expect(countWorkingDays({ start, end: r.result, includeStart: false, includeEnd: true }, calendar(nation)).workingDays).toBe(days);
        }
      }
    }
  });

  it("accepts the largest allowed number and rejects anything else", () => {
    expect(addWorkingDays({ start: d(2026, 1, 1), days: MAX_WORKING_DAYS }, NONE).workingDays).toBe(MAX_WORKING_DAYS);
    for (const days of [0, -1, 1.5, MAX_WORKING_DAYS + 1, Number.NaN]) {
      expect(() => addWorkingDays({ start: d(2026, 1, 1), days }, NONE)).toThrow(RangeError);
    }
  });
});

describe("coverage", () => {
  it("the real data covers 1 January 2021 to 31 December 2029", () => {
    expect(holidays.coverage).toEqual({ from: d(2021, 1, 1), to: d(2029, 12, 31) });
  });

  it("flags a range that starts before or ends after the data", () => {
    const c = holidays.coverage;
    expect(checkCoverage(c, d(2021, 1, 1), d(2029, 12, 31))).toEqual({ before: false, after: false });
    expect(checkCoverage(c, d(2020, 12, 31), d(2025, 1, 1))).toEqual({ before: true, after: false });
    expect(checkCoverage(c, d(2025, 1, 1), d(2030, 1, 1))).toEqual({ before: false, after: true });
    expect(checkCoverage(c, d(2019, 1, 1), d(2031, 1, 1))).toEqual({ before: true, after: true });
  });
});

describe("holiday calendars", () => {
  it("keeps two holidays on one date", () => {
    const serial: Serial = d(2026, 5, 4);
    const cal: HolidayCalendar = new Map([[serial, [
      { title: "A", date: "2026-05-04", serial, notes: "" },
      { title: "B", date: "2026-05-04", serial, notes: "" },
    ]]]);
    const r = countWorkingDays({ start: serial, end: serial, ...both }, cal);
    expect(r.workingDays).toBe(0);
    expect(r.holidays.map((h) => h.title)).toEqual(["A", "B"]);
  });
});
