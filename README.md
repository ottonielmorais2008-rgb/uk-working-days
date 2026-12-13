# UK working days counter

Count the working days between two dates, or find the date a number of working days after a start date, for England and Wales, Scotland or Northern Ireland. Weekends and that nation's bank holidays are left out, and the bank holidays that were left out are listed so the answer can be checked.

**Live site: https://uk-working-days-five.vercel.app**

Built with React, TypeScript and [GOV.UK Frontend](https://frontend.design-system.service.gov.uk/) styles and Design System patterns. It is an independent portfolio project. It is **not** a GOV.UK service and does not use the GOV.UK crest or logo.

## What it does

1. Pick a nation, because bank holidays differ (for example 2 January and St Andrew's Day in Scotland, St Patrick's Day and the Twelfth of July in Northern Ireland).
2. Enter a start date.
3. Choose what to work out:
   - **Between two dates**: how many working days there are from the start date to an end date. Both ends are included by default, and each can be left out with a checkbox.
   - **After a start date**: which date is N working days after the start date. The start date itself is never counted, so 1 working day after a Friday is the next Monday (or Tuesday if Monday is a bank holiday).
4. Read the answer, the weekends and bank holidays that were left out, and the list of those bank holidays with their names. Substitute days are marked, for example Boxing Day on Monday 28 December 2026.

### Behaviour worth knowing

- **Bank holiday data** comes from [www.gov.uk/bank-holidays.json](https://www.gov.uk/bank-holidays.json). That endpoint allows cross-origin requests (`access-control-allow-origin: *`, checked while building this), so the browser asks GOV.UK directly. A copy of the data is bundled only as a fallback.
- **While loading**, the form is usable and a status message says the data is loading. A result is only shown once there is data to calculate with.
- **If GOV.UK cannot be reached** (network error, timeout after 10 seconds, HTTP error, or data that is not in the expected shape) the page falls back to the bundled copy and says so in an "Important" notification banner and in a "data as of" note under every result. A **Try again** button asks GOV.UK again, and any result on the page is recalculated if that works.
- **Dates outside the data**: the data covers whole calendar years (currently 1 January 2021 to 31 December 2029). If a start date, end date or result falls outside that range, a warning explains that bank holidays outside the range are not left out and the result may be wrong. Weekends are still left out.
- **Validation** follows the GOV.UK pattern: an error summary at the top (the page title also starts with "Error:"), an error message above each field, and the offending parts of a date highlighted. Missing parts of a date, impossible dates such as 31 February or 29 February in a non-leap year, a missing nation or mode, an end date before the start date and an invalid number of working days are all caught.
- **Timezone safe**: dates are plain year-month-day values converted to a day number with integer arithmetic. The app never builds a JavaScript `Date`, so daylight saving changes and the viewer's timezone cannot shift an answer by a day.

## Accessibility

Designed for WCAG 2.1 AA using GOV.UK patterns:

- Date inputs are three labelled fields in a fieldset with a legend and hint, with numeric input mode.
- Radios with conditional reveal. Because the page does not load the GOV.UK JavaScript, the reveal is plain React.
- Error summary that takes focus after a failed submit, with links that move focus to the field.
- After a successful calculation, focus moves to the result heading and a live region announces data loading and recalculation.
- Skip link, one `h1`, landmarks for header and main, and visible focus styles from GOV.UK Frontend. The layout is responsive and was checked at 375 px wide for horizontal overflow.
- Text is not conveyed by colour alone, and the result is a summary list and a real table.

See [Tests](#tests) for what has and has not been checked.

## Tech

| Area | Choice |
| --- | --- |
| UI | React 19, TypeScript (strict) |
| Styles | govuk-frontend 6 Sass, imported per component, Arial fallback font |
| Build | Vite 8 |
| Tests | Vitest, Testing Library, axe-core, jsdom |
| Lint | ESLint 9 with typescript-eslint |
| CI | GitHub Actions: typecheck, lint, tests, build on every push and pull request |

The GOV.UK Transport typeface is licensed for use on GOV.UK only, so this project uses Arial. That is the documented fallback in GOV.UK Frontend. The component markup is a React reimplementation of the Design System HTML, so the GOV.UK JavaScript is not used.

### Layout of the code

- `src/lib/dates.ts`: civil date arithmetic (day numbers, weekdays, parsing and formatting). No `Date`.
- `src/lib/holidays.ts`: parses and validates the GOV.UK data, indexes it by nation, works out the coverage range.
- `src/lib/workingdays.ts`: counting between dates, adding working days, coverage check.
- `src/lib/validate.ts`: form validation and error messages.
- `src/lib/http.ts` and `src/lib/useHolidayData.ts`: fetch with timeout and cancellation, and the loading, live, fallback and retry state machine.
- `src/components/`: GOV.UK components (date input, radios, error summary, notification banner, warning text, summary list, table) and the result view.
- `src/data/bank-holidays-snapshot.json`: the bundled fallback copy.

## Run it locally

Node 20.9 or newer.

```bash
git clone https://github.com/ottonielmorais2008-rgb/uk-working-days.git
cd uk-working-days
npm install
npm run dev
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run build` | Typecheck, then production build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Run all tests once |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run snapshot` | Download the latest GOV.UK data into the bundled fallback copy |

## Tests

`npm test` runs **173 tests** in 7 files, all passing when this README was written:

| File | Tests | Covers |
| --- | ---: | --- |
| `tests/dates.test.ts` | 28 | Day numbers checked against `Date.UTC` for every day from 1900 to 2200, leap years (including 1900, 2000 and 2100), weekdays, month ends, parsing and formatting |
| `tests/workingdays.test.ts` | 32 | Same day, one day, Friday to Monday, weekend-only ranges, inclusive and exclusive ends, year boundaries, bank holidays on weekdays and weekends, substitute days, the three nations differing, adding working days across weekends and holidays, coverage boundaries |
| `tests/timezone.test.ts` | 1 | The same results with `TZ` set to seven timezones: UTC, Europe/London, America/Los_Angeles, Pacific/Kiritimati, Pacific/Pago_Pago, Australia/Lord_Howe and Asia/Kolkata |
| `tests/holidays.test.ts` | 27 | Parsing the real GOV.UK data shape, rejecting malformed data, coverage, indexing by nation |
| `tests/validate.test.ts` | 37 | Every validation message and boundary of the form |
| `tests/app.test.tsx` | 35 | The app in jsdom: loading, live data, fallback after network, HTTP and malformed data errors, retry, a result recalculated after retry, both modes, validation and the error summary, focus management, conditional fields, keyboard use, warnings outside the data range |
| `tests/a11y.test.tsx` | 13 | axe-core (WCAG 2.0 and 2.1 A and AA plus best-practice rules) on the whole document in loading, empty, both conditional states, error states, results with and without bank holidays, the outside-range warning, the fallback banner and the retry state |

Also run and passing: `tsc --noEmit`, `eslint .` and `vite build`.

### Live accessibility check

On 13 December 2026 the deployed site (https://uk-working-days-five.vercel.app) was checked in headless Google Chrome with [axe-core](https://github.com/dequelabs/axe-core) 4.14 (WCAG 2.0 and 2.1 A and AA rules plus best-practice rules), using the real GOV.UK data and real layout and colour contrast.

**Result: 16 page states, 0 violations, 0 items flagged as "needs review".** Colour contrast was evaluated on 11 to 251 elements per state.

| State | Violations |
| --- | ---: |
| Start page with live GOV.UK data | 0 |
| "Between two dates" fields revealed | 0 |
| "After a start date" field revealed | 0 |
| Error summary after an empty submit | 0 |
| Date errors on start and end date | 0 |
| Invalid number of working days | 0 |
| Result: 21 to 31 December 2026, England and Wales (7 working days, 2 bank holidays listed) | 0 |
| Result with no bank holidays (Scotland, 7 to 11 December 2026) | 0 |
| Result with the outside-the-data warning | 0 |
| Result: 10 working days after 10 March 2026, Northern Ireland | 0 |
| Fallback banner after a simulated HTTP 503 | 0 |
| Result calculated from the saved copy | 0 |
| Fallback banner after a simulated network failure | 0 |
| After a successful retry | 0 |
| Loading state (request held open) | 0 |
| 375 px wide viewport with a result | 0 |

The same run also confirmed, in the browser: GOV.UK answered the requests from the deployed origin with HTTP 200 and `access-control-allow-origin: *`; focus moves to the error summary after a failed submit and to the result heading after a successful one; the page title starts with "Error:" when there are errors; and there is no horizontal overflow at 375 px.

An automated check finds only part of the accessibility problems, so this is not a claim of WCAG conformance. See below for what is still untested.

The date tests use real values from the GOV.UK data, for example 21 to 31 December 2026 is 7 working days in all three nations (25 December and the substitute Boxing Day on 28 December), and the same Easter fortnight (30 March to 10 April 2026) gives 8 in England and Wales, 9 in Scotland and 8 in Northern Ireland.

### Not yet tested

- Manual testing with a screen reader (NVDA, JAWS, VoiceOver, TalkBack).
- Real devices; only headless desktop Chrome has been used for the live run.
- Browsers other than Chrome.
- Zoom to 200 to 400 percent, text-spacing overrides and Windows forced-colours mode.
- Colour contrast and other layout-dependent rules in the unit tests (jsdom has no layout). They were covered only by the live axe run above, in one browser.
- Usability testing with real users.
- The bank holiday data itself is GOV.UK's. It is not independently checked, and bank holidays announced after the data was last fetched are not known to the fallback copy.

## Data and licence

Bank holiday data: [GOV.UK](https://www.gov.uk/bank-holidays), published under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Styles and component markup follow [GOV.UK Frontend](https://github.com/alphagov/govuk-frontend) (MIT) and the GOV.UK Design System.

Source code: [MIT](LICENSE).
