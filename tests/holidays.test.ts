import { afterEach, describe, expect, it, vi } from "vitest";
import { toSerial } from "../src/lib/dates";
import { ApiError, describeError } from "../src/lib/errors";
import { BANK_HOLIDAYS_URL, fetchBankHolidays, nationLabel, parseBankHolidays } from "../src/lib/holidays";
import { getJson } from "../src/lib/http";
import { hangingFetch, holidays, json, mockFetch, rawHolidays } from "./helpers";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function failure(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error as ApiError;
  }
  throw new Error("Expected a failure");
}

const event = (date: string, title = "Test day", notes = "") => ({ title, date, notes, bunting: true });
const minimal = (events = [event("2026-05-04")]) => ({
  "england-and-wales": { division: "england-and-wales", events },
  scotland: { division: "scotland", events },
  "northern-ireland": { division: "northern-ireland", events },
});

describe("parseBankHolidays", () => {
  it("parses the real GOV.UK data for all three nations", () => {
    expect(holidays.nations["england-and-wales"]).toHaveLength(75);
    expect(holidays.nations.scotland).toHaveLength(85);
    expect(holidays.nations["northern-ireland"]).toHaveLength(93);
    const first = holidays.nations["england-and-wales"][0];
    expect(first).toMatchObject({ date: "2021-01-01", serial: toSerial(2021, 1, 1), notes: "" });
  });

  it("keeps the substitute days that are already in the data, with their notes", () => {
    const substitutes = holidays.nations["england-and-wales"].filter((h) => h.notes === "Substitute day");
    expect(substitutes.length).toBeGreaterThan(5);
    expect(holidays.nations["england-and-wales"].find((h) => h.date === "2026-12-28")).toMatchObject({ title: "Boxing Day", notes: "Substitute day" });
    // Boxing Day 2026 is a Saturday, so the data has no entry for 26 December itself.
    expect(holidays.nations["england-and-wales"].some((h) => h.date === "2026-12-26")).toBe(false);
  });

  it("sorts each nation's holidays by date", () => {
    for (const list of Object.values(holidays.nations)) {
      const serials = list.map((h) => h.serial);
      expect(serials).toEqual([...serials].sort((a, b) => a - b));
    }
  });

  it("covers whole years: 1 January 2021 to 31 December 2029", () => {
    expect(holidays.coverage).toEqual({ from: toSerial(2021, 1, 1), to: toSerial(2029, 12, 31) });
  });

  it("uses the years all three nations have, so a nation with a shorter list narrows the coverage", () => {
    const raw = minimal([event("2021-01-01"), event("2029-12-26")]);
    raw.scotland = { division: "scotland", events: [event("2023-01-02"), event("2025-12-25")] };
    expect(parseBankHolidays(raw).coverage).toEqual({ from: toSerial(2023, 1, 1), to: toSerial(2025, 12, 31) });
  });

  it("rejects data whose nations share no year", () => {
    const raw = minimal([event("2021-01-01"), event("2022-12-26")]);
    raw.scotland = { division: "scotland", events: [event("2026-01-02")] };
    expect(() => parseBankHolidays(raw)).toThrow(/common range/);
  });

  it("skips malformed events and keeps the good ones", () => {
    const raw = minimal([event("2026-05-04"), event("2026-02-30"), { title: 1, date: "2026-06-01" } as never, null as never, event("not a date")]);
    const parsed = parseBankHolidays(raw);
    expect(parsed.nations.scotland.map((h) => h.date)).toEqual(["2026-05-04"]);
  });

  it("treats missing notes as an empty string", () => {
    const raw = minimal([{ title: "A", date: "2026-05-04" } as never]);
    expect(parseBankHolidays(raw).nations.scotland[0].notes).toBe("");
  });

  it.each([null, "text", [], {}, { "england-and-wales": {} }, { ...minimal(), scotland: { events: [] } }, { ...minimal(), "northern-ireland": undefined }])(
    "rejects unusable data: %j",
    (data) => {
      expect(() => parseBankHolidays(data)).toThrow(ApiError);
    },
  );

  it("is not fooled by data that only some nations have", () => {
    const { scotland: _omit, ...rest } = rawHolidays;
    void _omit;
    expect(() => parseBankHolidays(rest)).toThrow(/scotland/);
  });

  it("names the nations in plain English", () => {
    expect(nationLabel("england-and-wales")).toBe("England and Wales");
    expect(nationLabel("northern-ireland")).toBe("Northern Ireland");
  });
});

describe("fetchBankHolidays", () => {
  it("requests the GOV.UK bank holidays URL and parses the answer", async () => {
    const fetchMock = mockFetch(() => json(rawHolidays));
    const result = await fetchBankHolidays();
    expect(fetchMock.mock.calls[0][0]).toBe("https://www.gov.uk/bank-holidays.json");
    expect(BANK_HOLIDAYS_URL).toBe("https://www.gov.uk/bank-holidays.json");
    expect(result.nations.scotland.length).toBe(85);
  });

  it.each([404, 429, 500, 503])("fails on HTTP %i", async (status) => {
    mockFetch(() => json({}, status));
    const error = await failure(fetchBankHolidays());
    expect(error.kind).toBe("http");
    expect(error.status).toBe(status);
  });

  it("fails on a network error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    expect((await failure(fetchBankHolidays())).kind).toBe("network");
  });

  it("fails on data that is not JSON, and on JSON that is not bank holidays", async () => {
    mockFetch(() => new Response("<html>", { status: 200 }));
    expect((await failure(fetchBankHolidays())).kind).toBe("parse");
    mockFetch(() => json({ hello: "world" }));
    expect((await failure(fetchBankHolidays())).kind).toBe("parse");
  });

  it("times out", async () => {
    vi.useFakeTimers();
    hangingFetch();
    const pending = failure(fetchBankHolidays({ timeoutMs: 10_000 }));
    await vi.advanceTimersByTimeAsync(10_000);
    const error = await pending;
    expect(error.kind).toBe("timeout");
    expect(error.message).toContain("10 seconds");
  });

  it("reports a caller abort as aborted, including an already-aborted signal", async () => {
    hangingFetch();
    const controller = new AbortController();
    const pending = failure(getJson("https://example.test", { signal: controller.signal }));
    controller.abort();
    expect((await pending).kind).toBe("aborted");
    expect((await failure(getJson("https://example.test", { signal: controller.signal }))).kind).toBe("aborted");
  });
});

describe("describeError", () => {
  it("gives a short reason for each failure", () => {
    expect(describeError(new ApiError("network", "x"), 10_000)).toBe("GOV.UK could not be reached");
    expect(describeError(new ApiError("timeout", "x"), 10_000)).toBe("GOV.UK did not respond within 10 seconds");
    expect(describeError(new ApiError("parse", "x"), 10_000)).toMatch(/could not read/);
    expect(describeError(new ApiError("http", "x", 503), 10_000)).toBe("GOV.UK answered with an error (HTTP 503)");
    expect(describeError(new Error("boom"), 10_000)).toBe("something went wrong");
  });
});
