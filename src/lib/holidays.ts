import { ApiError } from "./errors";
import { DEFAULT_TIMEOUT_MS, getJson } from "./http";
import { endOfYear, parseIso, startOfYear, type Serial } from "./dates";

export const BANK_HOLIDAYS_URL = "https://www.gov.uk/bank-holidays.json";

export type Nation = "england-and-wales" | "scotland" | "northern-ireland";

export const NATIONS: { value: Nation; label: string }[] = [
  { value: "england-and-wales", label: "England and Wales" },
  { value: "scotland", label: "Scotland" },
  { value: "northern-ireland", label: "Northern Ireland" },
];

export const nationLabel = (nation: Nation) => NATIONS.find((n) => n.value === nation)!.label;

export interface Holiday {
  title: string;
  /** ISO date, YYYY-MM-DD */
  date: string;
  serial: Serial;
  /** For example "Substitute day". Empty when there is no note. */
  notes: string;
}

export interface BankHolidays {
  nations: Record<Nation, Holiday[]>;
  /** The first and last day the data can speak for: 1 January of the first year to 31 December of the last year it covers. */
  coverage: { from: Serial; to: Serial };
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Turn the GOV.UK bank holidays JSON into typed data. Malformed events are skipped; a missing nation, or a nation
 * with no usable events, is an error, because a count without that nation's holidays would be wrong without saying so.
 * Substitute days (for example the Monday after a Christmas Day on a Saturday) are already separate events in the data
 * and are used as they are.
 */
export function parseBankHolidays(data: unknown): BankHolidays {
  if (!isObject(data)) throw new ApiError("parse", "Unexpected bank holidays response.");
  const nations = {} as Record<Nation, Holiday[]>;
  let firstYear = -Infinity;
  let lastYear = Infinity;
  for (const { value } of NATIONS) {
    const division = data[value];
    if (!isObject(division) || !Array.isArray(division.events)) throw new ApiError("parse", `No bank holidays for ${value}.`);
    const holidays = division.events.flatMap((event): Holiday[] => {
      if (!isObject(event) || typeof event.title !== "string" || typeof event.date !== "string") return [];
      const serial = parseIso(event.date);
      if (serial === undefined) return [];
      return [{ title: event.title, date: event.date, serial, notes: typeof event.notes === "string" ? event.notes : "" }];
    });
    if (holidays.length === 0) throw new ApiError("parse", `No usable bank holidays for ${value}.`);
    holidays.sort((a, b) => a.serial - b.serial);
    nations[value] = holidays;
    firstYear = Math.max(firstYear, Number(holidays[0].date.slice(0, 4)));
    lastYear = Math.min(lastYear, Number(holidays[holidays.length - 1].date.slice(0, 4)));
  }
  if (firstYear > lastYear) throw new ApiError("parse", "The bank holidays do not cover a common range of years.");
  return { nations, coverage: { from: startOfYear(firstYear), to: endOfYear(lastYear) } };
}

export interface HolidayFetchOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  url?: string;
}

export async function fetchBankHolidays({ signal, timeoutMs = DEFAULT_TIMEOUT_MS, url = BANK_HOLIDAYS_URL }: HolidayFetchOptions = {}): Promise<BankHolidays> {
  return parseBankHolidays(await getJson(url, { signal, timeoutMs }));
}
