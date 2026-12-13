import { isWeekend, type Serial } from "./dates";
import type { BankHolidays, Holiday, Nation } from "./holidays";

/** The bank holidays of one nation, by date. */
export type HolidayCalendar = Map<Serial, Holiday[]>;

export function calendarFor(data: BankHolidays, nation: Nation): HolidayCalendar {
  const calendar: HolidayCalendar = new Map();
  for (const holiday of data.nations[nation]) {
    const list = calendar.get(holiday.serial);
    if (list) list.push(holiday);
    else calendar.set(holiday.serial, [holiday]);
  }
  return calendar;
}

export interface Tally {
  /** Days in the range, weekends and bank holidays included. */
  calendarDays: number;
  weekendDays: number;
  /** Bank holidays that fall on a Monday to Friday in the range, in date order. Holidays on a weekend are not listed. */
  holidays: Holiday[];
  workingDays: number;
}

const emptyTally = (): Tally => ({ calendarDays: 0, weekendDays: 0, holidays: [], workingDays: 0 });

function addDay(tally: Tally, day: Serial, calendar: HolidayCalendar): boolean {
  tally.calendarDays += 1;
  if (isWeekend(day)) {
    tally.weekendDays += 1;
    return false;
  }
  const holidays = calendar.get(day);
  if (holidays) {
    tally.holidays.push(...holidays);
    return false;
  }
  tally.workingDays += 1;
  return true;
}

export interface CountRequest {
  start: Serial;
  end: Serial;
  /** Count the start date itself. */
  includeStart: boolean;
  /** Count the end date itself. */
  includeEnd: boolean;
}

export interface CountResult extends Tally {
  /** The first and last day actually counted. Undefined when the range is empty (for example the same day with one end excluded). */
  counted?: { from: Serial; to: Serial };
}

/** Working days between two dates: Monday to Friday, not a bank holiday. Both ends are counted unless excluded. */
export function countWorkingDays(request: CountRequest, calendar: HolidayCalendar): CountResult {
  const from = request.includeStart ? request.start : request.start + 1;
  const to = request.includeEnd ? request.end : request.end - 1;
  const tally = emptyTally();
  if (from > to) return tally;
  for (let day = from; day <= to; day++) addDay(tally, day, calendar);
  return { ...tally, counted: { from, to } };
}

export const MAX_WORKING_DAYS = 5000;

export interface AddRequest {
  start: Serial;
  /** A whole number from 1 to MAX_WORKING_DAYS. The start date itself is never counted. */
  days: number;
}

export interface AddResult extends Tally {
  /** The date of the Nth working day after the start date. */
  result: Serial;
}

/** The date of the Nth working day after the start date. Day 1 is the first working day after the start date. */
export function addWorkingDays(request: AddRequest, calendar: HolidayCalendar): AddResult {
  if (!Number.isInteger(request.days) || request.days < 1 || request.days > MAX_WORKING_DAYS) {
    throw new RangeError(`days must be a whole number from 1 to ${MAX_WORKING_DAYS}`);
  }
  const tally = emptyTally();
  let day = request.start;
  while (tally.workingDays < request.days) {
    day += 1;
    addDay(tally, day, calendar);
  }
  return { ...tally, result: day };
}

export interface CoverageCheck {
  before: boolean;
  after: boolean;
}

/** Does any part of the range from `first` to `last` fall outside the dates the bank holiday data covers? */
export function checkCoverage(coverage: BankHolidays["coverage"], first: Serial, last: Serial): CoverageCheck {
  return { before: first < coverage.from, after: last > coverage.to };
}
