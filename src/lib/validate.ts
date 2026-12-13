import { MAX_YEAR, MIN_YEAR, toSerial, type Serial } from "./dates";
import { NATIONS, type Nation } from "./holidays";
import { MAX_WORKING_DAYS, type AddRequest, type CountRequest } from "./workingdays";

export type Mode = "between" | "add";
export type DatePart = "day" | "month" | "year";

export interface DateParts {
  day: string;
  month: string;
  year: string;
}

export interface FormValues {
  nation: Nation | "";
  mode: Mode | "";
  start: DateParts;
  end: DateParts;
  days: string;
  includeStart: boolean;
  includeEnd: boolean;
}

export const emptyDate = (): DateParts => ({ day: "", month: "", year: "" });

export const emptyForm = (): FormValues => ({
  nation: "",
  mode: "",
  start: emptyDate(),
  end: emptyDate(),
  days: "",
  includeStart: true,
  includeEnd: true,
});

export type FieldName = "nation" | "mode" | "start" | "end" | "days";

export interface FieldError {
  field: FieldName;
  message: string;
  /** For date fields: which of day, month and year to highlight. */
  parts?: DatePart[];
  /** The id of the control the error summary link should focus. */
  anchor: string;
}

export type Request = ({ mode: "between" } & CountRequest | { mode: "add" } & AddRequest) & { nation: Nation };

export type Validation = { ok: true; request: Request } | { ok: false; errors: FieldError[] };

export const ids = {
  nation: `nation-${NATIONS[0].value}`,
  mode: "mode-between",
  start: "start-date-day",
  end: "end-date-day",
  days: "days",
} as const;

const PART_ID: Record<DatePart, string> = { day: "day", month: "month", year: "year" };

/** Error text follows the GOV.UK Design System date input pattern. */
function validateDate(parts: DateParts, field: "start" | "end", name: string): { serial?: Serial; error?: FieldError } {
  const clean = { day: parts.day.trim(), month: parts.month.trim(), year: parts.year.trim() };
  const root = field === "start" ? "start-date" : "end-date";
  const anchorFor = (part: DatePart) => `${root}-${PART_ID[part]}`;
  const missing = (["day", "month", "year"] as DatePart[]).filter((p) => clean[p] === "");
  const label = name.charAt(0).toUpperCase() + name.slice(1);
  if (missing.length === 3) {
    return { error: { field, message: `Enter ${field === "end" ? "an" : "a"} ${name}`, parts: ["day", "month", "year"], anchor: anchorFor("day") } };
  }
  if (missing.length > 0) {
    return { error: { field, message: `${label} must include a ${missing.join(" and ")}`, parts: missing, anchor: anchorFor(missing[0]) } };
  }
  const notNumbers = (["day", "month", "year"] as DatePart[]).filter((p) => !/^\d+$/.test(clean[p]));
  if (notNumbers.length > 0) {
    return { error: { field, message: `${label} must be a real date`, parts: ["day", "month", "year"], anchor: anchorFor(notNumbers[0]) } };
  }
  if (clean.year.length !== 4) {
    return { error: { field, message: "Year must include 4 numbers", parts: ["year"], anchor: anchorFor("year") } };
  }
  const year = Number(clean.year);
  if (year < MIN_YEAR || year > MAX_YEAR) {
    return { error: { field, message: `Year must be between ${MIN_YEAR} and ${MAX_YEAR}`, parts: ["year"], anchor: anchorFor("year") } };
  }
  const serial = toSerial(year, Number(clean.month), Number(clean.day));
  if (serial === undefined) {
    return { error: { field, message: `${label} must be a real date`, parts: ["day", "month", "year"], anchor: anchorFor("day") } };
  }
  return { serial };
}

function validateDays(text: string): { days?: number; error?: FieldError } {
  const value = text.trim().replace(/,/g, "");
  const error = (message: string): { error: FieldError } => ({ error: { field: "days", message, anchor: ids.days } });
  if (value === "") return error("Enter the number of working days");
  if (!/^\d+$/.test(value)) return error("Number of working days must be a whole number, like 10");
  const days = Number(value);
  if (days < 1) return error("Number of working days must be 1 or more");
  if (days > MAX_WORKING_DAYS) return error(`Number of working days must be ${MAX_WORKING_DAYS.toLocaleString("en-GB")} or fewer`);
  return { days };
}

/** Check the form, in the order it appears on the page. Returns every error at once, for the error summary. */
export function validate(values: FormValues): Validation {
  const errors: FieldError[] = [];

  if (values.nation === "") errors.push({ field: "nation", message: "Select a nation", anchor: ids.nation });
  const start = validateDate(values.start, "start", "start date");
  if (start.error) errors.push(start.error);
  if (values.mode === "") errors.push({ field: "mode", message: "Select what you want to work out", anchor: ids.mode });

  let end: Serial | undefined;
  let days: number | undefined;
  if (values.mode === "between") {
    const result = validateDate(values.end, "end", "end date");
    if (result.error) errors.push(result.error);
    end = result.serial;
    if (start.serial !== undefined && end !== undefined && end < start.serial) {
      errors.push({ field: "end", message: "End date must be the same as or after the start date", parts: ["day", "month", "year"], anchor: ids.end });
    }
  } else if (values.mode === "add") {
    const result = validateDays(values.days);
    if (result.error) errors.push(result.error);
    days = result.days;
  }

  if (errors.length > 0 || values.nation === "" || start.serial === undefined) return { ok: false, errors };
  if (values.mode === "between" && end !== undefined) {
    return { ok: true, request: { mode: "between", nation: values.nation, start: start.serial, end, includeStart: values.includeStart, includeEnd: values.includeEnd } };
  }
  if (values.mode === "add" && days !== undefined) {
    return { ok: true, request: { mode: "add", nation: values.nation, start: start.serial, days } };
  }
  return { ok: false, errors };
}
