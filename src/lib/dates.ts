/**
 * Plain calendar dates, with no time zones.
 *
 * A date is a whole number of days since 1970-01-01 (a "serial"), worked out with integer arithmetic
 * (Howard Hinnant's days-from-civil algorithm). The built-in Date object is never used, so the result can never
 * depend on the user's time zone or on daylight saving changes.
 */

export type Serial = number;

export const MIN_YEAR = 1900;
export const MAX_YEAR = 2200;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** The serial for a real calendar date, or undefined if year, month and day do not make a real date. */
export function toSerial(year: number, month: number, day: number): Serial | undefined {
  if (![year, month, day].every(Number.isInteger)) return undefined;
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) return undefined;
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (month + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export interface CivilDate {
  year: number;
  month: number;
  day: number;
}

export function fromSerial(serial: Serial): CivilDate {
  const z = serial + 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  const year = yoe + era * 400 + (month <= 2 ? 1 : 0);
  return { year, month, day };
}

/** 0 is Sunday, 6 is Saturday. 1 January 1970 was a Thursday. */
export const weekday = (serial: Serial) => (((serial + 4) % 7) + 7) % 7;
export const isWeekend = (serial: Serial) => weekday(serial) === 0 || weekday(serial) === 6;

const pad = (n: number, width: number) => String(n).padStart(width, "0");

export function toIso(serial: Serial): string {
  const { year, month, day } = fromSerial(serial);
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/** Parse strict YYYY-MM-DD. Returns undefined for anything else, including impossible dates such as 2026-02-30. */
export function parseIso(iso: string): Serial | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? toSerial(Number(m[1]), Number(m[2]), Number(m[3])) : undefined;
}

/** For example "Friday 25 December 2026". */
export function formatLong(serial: Serial): string {
  const { year, month, day } = fromSerial(serial);
  return `${WEEKDAYS[weekday(serial)]} ${day} ${MONTHS[month - 1]} ${year}`;
}

/** For example "25 December 2026". */
export function formatDate(serial: Serial): string {
  const { year, month, day } = fromSerial(serial);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

export const startOfYear = (year: number) => toSerial(year, 1, 1)!;
export const endOfYear = (year: number) => toSerial(year, 12, 31)!;
