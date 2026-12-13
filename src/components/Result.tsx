import type { Ref } from "react";
import { formatDate, formatLong, parseIso } from "../lib/dates";
import { nationLabel, type BankHolidays } from "../lib/holidays";
import type { Request } from "../lib/validate";
import {
  addWorkingDays,
  calendarFor,
  checkCoverage,
  countWorkingDays,
  type AddResult,
  type CountResult,
} from "../lib/workingdays";
import { SummaryList, WarningText } from "./govuk";

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

export type Outcome =
  | { kind: "between"; request: Extract<Request, { mode: "between" }>; result: CountResult; outside: { before: boolean; after: boolean } }
  | { kind: "add"; request: Extract<Request, { mode: "add" }>; result: AddResult; outside: { before: boolean; after: boolean } };

export function compute(request: Request, data: BankHolidays): Outcome {
  const calendar = calendarFor(data, request.nation);
  if (request.mode === "between") {
    const result = countWorkingDays(request, calendar);
    return { kind: "between", request, result, outside: checkCoverage(data.coverage, request.start, request.end) };
  }
  const result = addWorkingDays(request, calendar);
  return { kind: "add", request, result, outside: checkCoverage(data.coverage, request.start, result.result) };
}

export function Result({ outcome, data, headingRef }: { outcome: Outcome; data: BankHolidays; headingRef: Ref<HTMLHeadingElement> }) {
  const { result, request, outside } = outcome;
  const holidays = result.holidays;
  const coverageText = `${formatDate(data.coverage.from)} to ${formatDate(data.coverage.to)}`;
  const outsideText =
    outside.before && outside.after
      ? "start before and end after"
      : outside.before
        ? "start before"
        : "end after";

  const rows =
    outcome.kind === "between"
      ? [
          { key: "Nation", value: nationLabel(request.nation) },
          { key: "Start date", value: `${formatLong(outcome.request.start)}${outcome.request.includeStart ? "" : " (not counted)"}` },
          { key: "End date", value: `${formatLong(outcome.request.end)}${outcome.request.includeEnd ? "" : " (not counted)"}` },
          {
            key: "Days counted",
            value: outcome.result.counted
              ? `${formatLong(outcome.result.counted.from)} to ${formatLong(outcome.result.counted.to)}`
              : "No days: the start and end dates leave nothing to count",
          },
          { key: "Calendar days counted", value: outcome.result.calendarDays.toLocaleString("en-GB") },
          { key: "Weekend days left out", value: outcome.result.weekendDays.toLocaleString("en-GB") },
          { key: "Bank holidays left out", value: holidays.length.toLocaleString("en-GB") },
          { key: "Working days", value: outcome.result.workingDays.toLocaleString("en-GB") },
        ]
      : [
          { key: "Nation", value: nationLabel(request.nation) },
          { key: "Start date (not counted)", value: formatLong(outcome.request.start) },
          { key: "Working days added", value: outcome.request.days.toLocaleString("en-GB") },
          { key: "Calendar days from start to result", value: outcome.result.calendarDays.toLocaleString("en-GB") },
          { key: "Weekend days left out", value: outcome.result.weekendDays.toLocaleString("en-GB") },
          { key: "Bank holidays left out", value: holidays.length.toLocaleString("en-GB") },
          { key: "Date reached", value: formatLong(outcome.result.result) },
        ];

  return (
    <section aria-labelledby="result-heading" className="result" data-testid="result">
      <h2 className="govuk-heading-l" id="result-heading" ref={headingRef} tabIndex={-1}>
        Result
      </h2>

      {outside.before || outside.after ? (
        <WarningText>
          These dates {outsideText} the dates covered by the bank holiday data ({coverageText}). Bank holidays outside that range are
          not left out, so this result may be wrong. Weekends are still left out.
        </WarningText>
      ) : null}

      {outcome.kind === "between" ? (
        <p className="govuk-heading-xl govuk-!-margin-bottom-4">{plural(outcome.result.workingDays, "working day")}</p>
      ) : (
        <>
          <p className="govuk-body-l govuk-!-margin-bottom-1">
            {plural(outcome.request.days, "working day")} after {formatLong(outcome.request.start)} is
          </p>
          <p className="govuk-heading-xl govuk-!-margin-bottom-4">{formatLong(outcome.result.result)}</p>
        </>
      )}

      <SummaryList rows={rows} />

      <h3 className="govuk-heading-m">Bank holidays left out</h3>
      {holidays.length === 0 ? (
        <p className="govuk-body">No bank holidays in {nationLabel(request.nation)} fall on a weekday in this period.</p>
      ) : (
        <table className="govuk-table">
          <caption className="govuk-table__caption govuk-visually-hidden">
            {plural(holidays.length, "bank holiday")} in {nationLabel(request.nation)} left out of the count
          </caption>
          <thead className="govuk-table__head">
            <tr className="govuk-table__row">
              <th scope="col" className="govuk-table__header">
                Date
              </th>
              <th scope="col" className="govuk-table__header">
                Bank holiday
              </th>
              <th scope="col" className="govuk-table__header">
                Note
              </th>
            </tr>
          </thead>
          <tbody className="govuk-table__body">
            {holidays.map((holiday) => (
              <tr className="govuk-table__row" key={`${holiday.date}-${holiday.title}`}>
                <th scope="row" className="govuk-table__header">
                  <time dateTime={holiday.date}>{formatLong(parseIso(holiday.date)!)}</time>
                </th>
                <td className="govuk-table__cell">{holiday.title}</td>
                <td className="govuk-table__cell">{holiday.notes || "\u2013"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="govuk-body-s">
        Only bank holidays that fall on a Monday to Friday are listed. A substitute day, such as the Monday after a Christmas Day
        on a Saturday, is a separate bank holiday in the data and is left out like any other.
      </p>
    </section>
  );
}
