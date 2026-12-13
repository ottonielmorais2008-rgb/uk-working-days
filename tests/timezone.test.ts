import { afterAll, describe, expect, it } from "vitest";
import { formatLong, toSerial } from "../src/lib/dates";
import { addWorkingDays, countWorkingDays } from "../src/lib/workingdays";
import { calendar } from "./helpers";

// The date logic never uses Date, so the answers must be identical in every time zone, including zones whose clocks
// change during the ranges below. This test switches the process time zone and checks that it really changed.

const ZONES = ["UTC", "Europe/London", "America/Los_Angeles", "Pacific/Kiritimati", "Pacific/Pago_Pago", "Australia/Lord_Howe", "Asia/Kolkata"];
const originalZone = process.env.TZ;

function battery() {
  const d = (y: number, m: number, day: number) => toSerial(y, m, day)!;
  const ew = calendar("england-and-wales");
  const sco = calendar("scotland");
  return {
    clocksForward: countWorkingDays({ start: d(2026, 3, 27), end: d(2026, 3, 31), includeStart: true, includeEnd: true }, ew).workingDays,
    clocksBack: countWorkingDays({ start: d(2026, 10, 23), end: d(2026, 10, 28), includeStart: true, includeEnd: true }, ew).workingDays,
    christmas: countWorkingDays({ start: d(2026, 12, 21), end: d(2026, 12, 31), includeStart: true, includeEnd: true }, ew).workingDays,
    scotland: countWorkingDays({ start: d(2027, 12, 23), end: d(2028, 1, 4), includeStart: true, includeEnd: true }, sco).workingDays,
    year: countWorkingDays({ start: d(2026, 1, 1), end: d(2026, 12, 31), includeStart: true, includeEnd: true }, ew).workingDays,
    add: formatLong(addWorkingDays({ start: d(2026, 12, 24), days: 4 }, ew).result),
    addAcrossClocks: formatLong(addWorkingDays({ start: d(2026, 3, 26), days: 2 }, ew).result),
  };
}

describe("time zone safety", () => {
  const expected = {
    clocksForward: 3,
    clocksBack: 4,
    christmas: 7,
    scotland: 5,
    year: 253,
    add: "Monday 4 January 2027",
    addAcrossClocks: "Monday 30 March 2026",
  };

  it("gives the same answers in every time zone", () => {
    const offsets = new Set<number>();
    for (const zone of ZONES) {
      process.env.TZ = zone;
      offsets.add(new Date(2026, 6, 1, 12).getTimezoneOffset());
      expect(battery(), zone).toEqual(expected);
    }
    // The zones really were applied: the local offsets on 1 July 2026 are not all the same.
    expect(offsets.size).toBeGreaterThan(3);
  });

  afterAll(() => {
    if (originalZone === undefined) delete process.env.TZ;
    else process.env.TZ = originalZone;
  });
});
