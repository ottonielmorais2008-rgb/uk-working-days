import { describe, expect, it } from "vitest";
import { toSerial } from "../src/lib/dates";
import { emptyForm, validate, type FormValues } from "../src/lib/validate";

const date = (day: string, month: string, year: string) => ({ day, month, year });
const between = (over: Partial<FormValues> = {}): FormValues => ({
  ...emptyForm(),
  nation: "england-and-wales",
  mode: "between",
  start: date("21", "12", "2026"),
  end: date("31", "12", "2026"),
  ...over,
});
const add = (over: Partial<FormValues> = {}): FormValues => ({ ...between(), mode: "add", days: "5", ...over });

function errorsOf(values: FormValues) {
  const result = validate(values);
  if (result.ok) throw new Error("Expected errors");
  return result.errors;
}

describe("validate: valid forms", () => {
  it("turns a between-dates form into a request", () => {
    const result = validate(between());
    expect(result).toEqual({
      ok: true,
      request: { mode: "between", nation: "england-and-wales", start: toSerial(2026, 12, 21), end: toSerial(2026, 12, 31), includeStart: true, includeEnd: true },
    });
  });

  it("accepts the same start and end date", () => {
    expect(validate(between({ end: date("21", "12", "2026") })).ok).toBe(true);
  });

  it("turns an add-days form into a request", () => {
    expect(validate(add({ days: "20" }))).toEqual({ ok: true, request: { mode: "add", nation: "england-and-wales", start: toSerial(2026, 12, 21), days: 20 } });
  });

  it("trims spaces and accepts leading zeros and thousands separators", () => {
    const result = validate(add({ start: date(" 05 ", "03", " 2026 "), days: " 1,000 " }));
    expect(result).toMatchObject({ ok: true, request: { start: toSerial(2026, 3, 5), days: 1000 } });
  });

  it("carries the include flags", () => {
    expect(validate(between({ includeStart: false, includeEnd: false }))).toMatchObject({ ok: true, request: { includeStart: false, includeEnd: false } });
  });

  it("ignores the other mode's fields", () => {
    expect(validate(between({ days: "banana" })).ok).toBe(true);
    expect(validate(add({ end: date("", "", "") })).ok).toBe(true);
  });
});

describe("validate: nation and mode", () => {
  it("asks for the nation and the kind of calculation, in page order", () => {
    const errors = errorsOf(emptyForm());
    expect(errors.map((e) => [e.field, e.message])).toEqual([
      ["nation", "Select a nation"],
      ["start", "Enter a start date"],
      ["mode", "Select what you want to work out"],
    ]);
    expect(errors.map((e) => e.anchor)).toEqual(["nation-england-and-wales", "start-date-day", "mode-between"]);
  });
});

describe("validate: dates follow the GOV.UK date input pattern", () => {
  it.each([
    [date("", "", ""), "Enter a start date", ["day", "month", "year"], "start-date-day"],
    [date("", "12", "2026"), "Start date must include a day", ["day"], "start-date-day"],
    [date("21", "", "2026"), "Start date must include a month", ["month"], "start-date-month"],
    [date("21", "12", ""), "Start date must include a year", ["year"], "start-date-year"],
    [date("", "", "2026"), "Start date must include a day and month", ["day", "month"], "start-date-day"],
    [date("21", "", ""), "Start date must include a month and year", ["month", "year"], "start-date-month"],
    [date("", "12", ""), "Start date must include a day and year", ["day", "year"], "start-date-day"],
    [date("31", "2", "2026"), "Start date must be a real date", ["day", "month", "year"], "start-date-day"],
    [date("29", "2", "2027"), "Start date must be a real date", ["day", "month", "year"], "start-date-day"],
    [date("0", "12", "2026"), "Start date must be a real date", ["day", "month", "year"], "start-date-day"],
    [date("21", "13", "2026"), "Start date must be a real date", ["day", "month", "year"], "start-date-day"],
    [date("ab", "12", "2026"), "Start date must be a real date", ["day", "month", "year"], "start-date-day"],
    [date("21", "Dec", "2026"), "Start date must be a real date", ["day", "month", "year"], "start-date-month"],
    [date("2.5", "12", "2026"), "Start date must be a real date", ["day", "month", "year"], "start-date-day"],
    [date("21", "12", "26"), "Year must include 4 numbers", ["year"], "start-date-year"],
    [date("21", "12", "20266"), "Year must include 4 numbers", ["year"], "start-date-year"],
    [date("21", "12", "1899"), "Year must be between 1900 and 2200", ["year"], "start-date-year"],
    [date("21", "12", "2201"), "Year must be between 1900 and 2200", ["year"], "start-date-year"],
  ])("start %j → %s", (start, message, parts, anchor) => {
    const errors = errorsOf(between({ start }));
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ field: "start", message, parts, anchor });
  });

  it("accepts 29 February in a leap year and the year limits", () => {
    expect(validate(between({ start: date("29", "2", "2028"), end: date("1", "3", "2028") })).ok).toBe(true);
    expect(validate(between({ start: date("1", "1", "1900"), end: date("31", "12", "2200") })).ok).toBe(true);
  });

  it("uses the end date's own name and ids", () => {
    const errors = errorsOf(between({ end: date("", "1", "2027") }));
    expect(errors[0]).toMatchObject({ field: "end", message: "End date must include a day", anchor: "end-date-day" });
    expect(errorsOf(between({ end: date("", "", "") }))[0].message).toBe("Enter an end date");
  });

  it("rejects an end date before the start date, and accepts the same day", () => {
    const errors = errorsOf(between({ end: date("20", "12", "2026") }));
    expect(errors).toEqual([expect.objectContaining({ field: "end", message: "End date must be the same as or after the start date", anchor: "end-date-day" })]);
    expect(validate(between({ end: date("21", "12", "2026") })).ok).toBe(true);
  });

  it("reports start and end problems together", () => {
    const errors = errorsOf(between({ start: date("", "", ""), end: date("32", "1", "2027") }));
    expect(errors.map((e) => e.field)).toEqual(["start", "end"]);
  });
});

describe("validate: number of working days", () => {
  it.each([
    ["", "Enter the number of working days"],
    ["  ", "Enter the number of working days"],
    ["abc", "Number of working days must be a whole number, like 10"],
    ["2.5", "Number of working days must be a whole number, like 10"],
    ["-3", "Number of working days must be a whole number, like 10"],
    ["0", "Number of working days must be 1 or more"],
    ["5001", "Number of working days must be 5,000 or fewer"],
  ])("%j → %s", (days, message) => {
    expect(errorsOf(add({ days }))).toEqual([expect.objectContaining({ field: "days", message, anchor: "days" })]);
  });

  it("accepts 1 and 5000", () => {
    expect(validate(add({ days: "1" })).ok).toBe(true);
    expect(validate(add({ days: "5000" })).ok).toBe(true);
  });
});
