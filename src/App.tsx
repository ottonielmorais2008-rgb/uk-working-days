import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Checkboxes, DateInput, ErrorSummary, NotificationBanner, Radios, TextInput } from "./components/govuk";
import { compute, Result } from "./components/Result";
import { formatDate, parseIso } from "./lib/dates";
import { NATIONS } from "./lib/holidays";
import { bundledSnapshot, useHolidayData, type Loader, type Snapshot } from "./lib/useHolidayData";
import { emptyForm, ids, validate, type FieldError, type FieldName, type FormValues, type Mode, type Request } from "./lib/validate";

const TITLE = "UK working days counter";
const REPO_URL = "https://github.com/ottonielmorais2008-rgb/uk-working-days";

const londonDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });

export interface AppProps {
  loader?: Loader;
  snapshot?: Snapshot;
  now?: () => Date;
  timeoutMs?: number;
}

export function App({ loader, snapshot = bundledSnapshot, now, timeoutMs }: AppProps) {
  const { state, retry } = useHolidayData({ loader, snapshot, now, timeoutMs });
  const [values, setValues] = useState<FormValues>(emptyForm);
  const [errors, setErrors] = useState<FieldError[]>([]);
  const [request, setRequest] = useState<Request>();
  const [submits, setSubmits] = useState(0);
  const summaryRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLHeadingElement>(null);

  const data = state.phase === "loading" ? undefined : state.data;
  const outcome = useMemo(() => (request && data ? compute(request, data) : undefined), [request, data]);

  useEffect(() => {
    document.title = errors.length > 0 ? `Error: ${TITLE}` : TITLE;
  }, [errors]);

  // After a submit, move focus to the error summary, or to the result.
  useEffect(() => {
    if (submits === 0) return;
    if (errors.length > 0) summaryRef.current?.focus();
    else resultRef.current?.focus();
  }, [submits]);

  const errorFor = (field: FieldName) => errors.find((e) => e.field === field);
  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => setValues((current) => ({ ...current, [key]: value }));

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const check = validate(values);
    if (check.ok) {
      setErrors([]);
      setRequest(check.request);
    } else {
      setErrors(check.errors);
    }
    setSubmits((n) => n + 1);
  }

  let status = "";
  if (state.phase === "loading") status = "Loading bank holiday data from GOV.UK.";
  else if (state.phase === "live") status = state.updated ? "Bank holiday data updated from GOV.UK. Any result below has been recalculated." : "Bank holiday data loaded from GOV.UK.";
  else if (state.retrying) status = "Trying again to load bank holiday data from GOV.UK.";
  else status = `We could not load the latest bank holidays. Using a saved copy from ${formatDate(parseDay(state.fetchedOn))}.`;

  return (
    <>
      <a href="#main-content" className="govuk-skip-link" data-module="govuk-skip-link">
        Skip to main content
      </a>
      <header className="site-header">
        <div className="govuk-width-container">
          <p className="site-header__name">{TITLE}</p>
        </div>
      </header>

      <div className="govuk-width-container">
        <main className="govuk-main-wrapper" id="main-content" tabIndex={-1}>
          <div className="govuk-phase-banner">
            <p className="govuk-phase-banner__content">
              <strong className="govuk-tag govuk-phase-banner__content__tag">Unofficial</strong>
              <span className="govuk-phase-banner__text">
                This is an independent portfolio project built with the GOV.UK Design System. It is not a GOV.UK service.
              </span>
            </p>
          </div>

          <div className="govuk-grid-row">
            <div className="govuk-grid-column-two-thirds">
              <p role="status" className="govuk-visually-hidden">
                {status}
              </p>

              {errors.length > 0 && <ErrorSummary errors={errors} innerRef={summaryRef} />}

              <h1 className="govuk-heading-xl">{TITLE}</h1>
              <p className="govuk-body-l">
                Count the working days between two dates, or find the date a number of working days after a start date. Weekends and
                bank holidays are left out.
              </p>

              {state.phase === "loading" && (
                <p className="govuk-body" data-testid="loading">
                  Loading bank holiday data from GOV.UK…
                </p>
              )}

              {state.phase === "fallback" && (
                <NotificationBanner titleId="data-fallback-title">
                  <p className="govuk-notification-banner__heading">We could not load the latest bank holidays.</p>
                  <p className="govuk-body">
                    {state.reason.charAt(0).toUpperCase() + state.reason.slice(1)}. This page is using a saved copy of the GOV.UK
                    data from {formatDate(parseDay(state.fetchedOn))}. Bank holidays announced since then are missing.
                  </p>
                  <button type="button" className="govuk-button govuk-button--secondary govuk-!-margin-bottom-0" onClick={retry} disabled={state.retrying} aria-disabled={state.retrying}>
                    {state.retrying ? "Trying again…" : "Try again"}
                  </button>
                </NotificationBanner>
              )}

              {state.phase !== "loading" && (
                <form onSubmit={onSubmit} noValidate aria-label="Working days calculator">
                  <Radios
                    name="nation"
                    legend="Which nation's bank holidays apply?"
                    hint="Bank holidays are different in each part of the UK."
                    items={NATIONS.map((n) => ({ value: n.value, label: n.label }))}
                    value={values.nation}
                    onChange={(value) => set("nation", value)}
                    error={errorFor("nation")}
                  />

                  <DateInput
                    id="start-date"
                    legend="Start date"
                    hint="For example, 24 12 2026"
                    value={values.start}
                    onChange={(value) => set("start", value)}
                    error={errorFor("start")}
                  />

                  <Radios<Mode>
                    name="mode"
                    legend="What do you want to work out?"
                    items={[
                      {
                        value: "between",
                        label: "The number of working days between two dates",
                        conditional: (
                          <>
                            <DateInput
                              id="end-date"
                              legend="End date"
                              hint="For example, 4 1 2027"
                              value={values.end}
                              onChange={(value) => set("end", value)}
                              error={errorFor("end")}
                            />
                            <Checkboxes
                              legend="Days to count"
                              hint="Untick a box to leave that day out of the count."
                              idPrefix="include"
                              items={[
                                { name: "includeStart", label: "Count the start date", checked: values.includeStart, onChange: (v) => set("includeStart", v) },
                                { name: "includeEnd", label: "Count the end date", checked: values.includeEnd, onChange: (v) => set("includeEnd", v) },
                              ]}
                            />
                          </>
                        ),
                      },
                      {
                        value: "add",
                        label: "The date a number of working days after the start date",
                        conditional: (
                          <TextInput
                            id={ids.days}
                            label="Number of working days"
                            hint="The start date is not counted. Day 1 is the first working day after it."
                            value={values.days}
                            onChange={(value) => set("days", value)}
                            error={errorFor("days")}
                            suffix="working days"
                          />
                        ),
                      },
                    ]}
                    value={values.mode}
                    onChange={(value) => set("mode", value)}
                    error={errorFor("mode")}
                  />

                  <button type="submit" className="govuk-button" data-module="govuk-button" data-prevent-double-click="true">
                    Calculate
                  </button>
                </form>
              )}

              {outcome && data && <Result outcome={outcome} data={data} headingRef={resultRef} />}

              {state.phase !== "loading" && (
                <p className="govuk-body-s data-note" data-testid="data-note">
                  {state.phase === "live"
                    ? `Bank holiday data: GOV.UK, loaded on ${londonDate.format(state.loadedAt)}. `
                    : `Bank holiday data: saved copy of GOV.UK data from ${formatDate(parseDay(state.fetchedOn))}. `}
                  {`It covers ${formatDate(state.data.coverage.from)} to ${formatDate(state.data.coverage.to)}.`}
                </p>
              )}
            </div>
          </div>
        </main>
      </div>

      <footer className="govuk-footer">
        <div className="govuk-width-container">
          <div className="govuk-footer__meta">
            <div className="govuk-footer__meta-item govuk-footer__meta-item--grow">
              <h2 className="govuk-visually-hidden">Support links</h2>
              <ul className="govuk-footer__inline-list">
                <li className="govuk-footer__inline-list-item">
                  <a className="govuk-footer__link" href={REPO_URL}>
                    Source code
                  </a>
                </li>
                <li className="govuk-footer__inline-list-item">
                  <a className="govuk-footer__link" href="https://www.gov.uk/bank-holidays">
                    Bank holidays on GOV.UK
                  </a>
                </li>
              </ul>
              <span className="govuk-footer__licence-description">
                Contains public sector information licensed under the{" "}
                <a className="govuk-footer__link" href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" rel="license">
                  Open Government Licence v3.0
                </a>
                . An independent portfolio project, not affiliated with GOV.UK. Styled with{" "}
                <a className="govuk-footer__link" href="https://design-system.service.gov.uk/">
                  GOV.UK Frontend
                </a>{" "}
                (MIT).
              </span>
            </div>
          </div>
        </div>
      </footer>
    </>
  );
}

const parseDay = (iso: string) => parseIso(iso) ?? 0;
