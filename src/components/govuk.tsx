import { Fragment, type ReactNode, type Ref } from "react";
import type { DatePart, DateParts, FieldError } from "../lib/validate";

/**
 * React versions of the GOV.UK Design System components used here. The markup and class names are the ones in the
 * govuk-frontend templates (v6), so the real govuk-frontend stylesheet styles them.
 */

export function ErrorMessage({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="govuk-error-message">
      <span className="govuk-visually-hidden">Error:</span> {children}
    </p>
  );
}

export function Hint({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div id={id} className="govuk-hint">
      {children}
    </div>
  );
}

interface FieldsetProps {
  legend: string;
  legendSize?: "l" | "m" | "s";
  asHeading?: boolean;
  describedBy?: string;
  role?: string;
  children: ReactNode;
}

export function Fieldset({ legend, legendSize = "m", asHeading = true, describedBy, role, children }: FieldsetProps) {
  return (
    <fieldset className="govuk-fieldset" aria-describedby={describedBy || undefined} role={role}>
      <legend className={`govuk-fieldset__legend govuk-fieldset__legend--${legendSize}`}>
        {asHeading ? <h2 className="govuk-fieldset__heading">{legend}</h2> : legend}
      </legend>
      {children}
    </fieldset>
  );
}

export function FormGroup({ error, children }: { error?: boolean; children: ReactNode }) {
  return <div className={`govuk-form-group${error ? " govuk-form-group--error" : ""}`}>{children}</div>;
}

export function ErrorSummary({ errors, innerRef }: { errors: FieldError[]; innerRef: Ref<HTMLDivElement> }) {
  return (
    <div className="govuk-error-summary" ref={innerRef} tabIndex={-1} data-testid="error-summary">
      <div role="alert">
        <h2 className="govuk-error-summary__title">There is a problem</h2>
        <div className="govuk-error-summary__body">
          <ul className="govuk-list govuk-error-summary__list">
            {errors.map((error) => (
              <li key={`${error.field}-${error.message}`}>
                <a
                  href={`#${error.anchor}`}
                  onClick={(event) => {
                    // Move focus to the field, as the govuk-frontend error summary script does.
                    const target = document.getElementById(error.anchor);
                    if (target) {
                      event.preventDefault();
                      target.scrollIntoView?.();
                      target.focus();
                    }
                  }}
                >
                  {error.message}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

interface DateInputProps {
  id: string;
  legend: string;
  hint: string;
  value: DateParts;
  onChange: (value: DateParts) => void;
  error?: FieldError;
}

const PART_LABEL: Record<DatePart, string> = { day: "Day", month: "Month", year: "Year" };
const PART_WIDTH: Record<DatePart, string> = { day: "2", month: "2", year: "4" };

export function DateInput({ id, legend, hint, value, onChange, error }: DateInputProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hintId, error ? errorId : ""].filter(Boolean).join(" ");
  return (
    <FormGroup error={!!error}>
      <Fieldset legend={legend} describedBy={describedBy} role="group">
        <Hint id={hintId}>{hint}</Hint>
        {error && <ErrorMessage id={errorId}>{error.message}</ErrorMessage>}
        <div className="govuk-date-input" id={id}>
          {(["day", "month", "year"] as DatePart[]).map((part) => (
            <div className="govuk-date-input__item" key={part}>
              <div className="govuk-form-group">
                <label className="govuk-label govuk-date-input__label" htmlFor={`${id}-${part}`}>
                  {PART_LABEL[part]}
                </label>
                <input
                  className={`govuk-input govuk-date-input__input govuk-input--width-${PART_WIDTH[part]}${error?.parts?.includes(part) ? " govuk-input--error" : ""}`}
                  id={`${id}-${part}`}
                  name={`${id}-${part}`}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={value[part]}
                  onChange={(event) => onChange({ ...value, [part]: event.target.value })}
                />
              </div>
            </div>
          ))}
        </div>
      </Fieldset>
    </FormGroup>
  );
}

export interface RadioItem<T extends string> {
  value: T;
  label: string;
  hint?: string;
  /** Content revealed when this radio is selected (the GOV.UK "conditionally revealing" pattern). */
  conditional?: ReactNode;
}

interface RadiosProps<T extends string> {
  name: string;
  legend: string;
  hint?: string;
  items: RadioItem<T>[];
  value: T | "";
  onChange: (value: T) => void;
  error?: FieldError;
}

export function Radios<T extends string>({ name, legend, hint, items, value, onChange, error }: RadiosProps<T>) {
  const hintId = `${name}-hint`;
  const errorId = `${name}-error`;
  const describedBy = [hint ? hintId : "", error ? errorId : ""].filter(Boolean).join(" ");
  return (
    <FormGroup error={!!error}>
      <Fieldset legend={legend} describedBy={describedBy}>
        {hint && <Hint id={hintId}>{hint}</Hint>}
        {error && <ErrorMessage id={errorId}>{error.message}</ErrorMessage>}
        <div className="govuk-radios" data-module="govuk-radios">
          {items.map((item) => {
            const id = `${name}-${item.value}`;
            const conditionalId = `conditional-${id}`;
            const checked = value === item.value;
            return (
              <Fragment key={item.value}>
                <div className="govuk-radios__item">
                  <input
                    className="govuk-radios__input"
                    id={id}
                    name={name}
                    type="radio"
                    value={item.value}
                    checked={checked}
                    onChange={() => onChange(item.value)}
                    aria-controls={item.conditional ? conditionalId : undefined}
                    aria-describedby={item.hint ? `${id}-item-hint` : undefined}
                  />
                  <label className="govuk-label govuk-radios__label" htmlFor={id}>
                    {item.label}
                  </label>
                  {item.hint && (
                    <div id={`${id}-item-hint`} className="govuk-hint govuk-radios__hint">
                      {item.hint}
                    </div>
                  )}
                </div>
                {item.conditional && (
                  <div className={`govuk-radios__conditional${checked ? "" : " govuk-radios__conditional--hidden"}`} id={conditionalId}>
                    {item.conditional}
                  </div>
                )}
              </Fragment>
            );
          })}
        </div>
      </Fieldset>
    </FormGroup>
  );
}

interface CheckboxItem {
  name: string;
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function Checkboxes({ legend, hint, idPrefix, items }: { legend: string; hint: string; idPrefix: string; items: CheckboxItem[] }) {
  const hintId = `${idPrefix}-hint`;
  return (
    <FormGroup>
      <Fieldset legend={legend} legendSize="s" asHeading={false} describedBy={hintId}>
        <Hint id={hintId}>{hint}</Hint>
        <div className="govuk-checkboxes govuk-checkboxes--small" data-module="govuk-checkboxes">
          {items.map((item) => (
            <div className="govuk-checkboxes__item" key={item.name}>
              <input
                className="govuk-checkboxes__input"
                id={`${idPrefix}-${item.name}`}
                name={item.name}
                type="checkbox"
                checked={item.checked}
                onChange={(event) => item.onChange(event.target.checked)}
              />
              <label className="govuk-label govuk-checkboxes__label" htmlFor={`${idPrefix}-${item.name}`}>
                {item.label}
              </label>
            </div>
          ))}
        </div>
      </Fieldset>
    </FormGroup>
  );
}

interface TextInputProps {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  error?: FieldError;
  suffix?: string;
}

export function TextInput({ id, label, hint, value, onChange, error, suffix }: TextInputProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : "", error ? errorId : ""].filter(Boolean).join(" ");
  return (
    <FormGroup error={!!error}>
      <label className="govuk-label govuk-label--s" htmlFor={id}>
        {label}
      </label>
      {hint && <Hint id={hintId}>{hint}</Hint>}
      {error && <ErrorMessage id={errorId}>{error.message}</ErrorMessage>}
      <div className="govuk-input__wrapper">
        <input
          className={`govuk-input govuk-input--width-5${error ? " govuk-input--error" : ""}`}
          id={id}
          name={id}
          type="text"
          inputMode="numeric"
          spellCheck={false}
          autoComplete="off"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-describedby={describedBy || undefined}
        />
        {suffix && (
          <div className="govuk-input__suffix" aria-hidden="true">
            {suffix}
          </div>
        )}
      </div>
    </FormGroup>
  );
}

export function WarningText({ children }: { children: ReactNode }) {
  return (
    <div className="govuk-warning-text">
      <span className="govuk-warning-text__icon" aria-hidden="true">
        !
      </span>
      <strong className="govuk-warning-text__text">
        <span className="govuk-visually-hidden">Warning</span>
        {children}
      </strong>
    </div>
  );
}

export function NotificationBanner({ titleId, title = "Important", children }: { titleId: string; title?: string; children: ReactNode }) {
  return (
    <div className="govuk-notification-banner" role="region" aria-labelledby={titleId}>
      <div className="govuk-notification-banner__header">
        <h2 className="govuk-notification-banner__title" id={titleId}>
          {title}
        </h2>
      </div>
      <div className="govuk-notification-banner__content">{children}</div>
    </div>
  );
}

export function SummaryList({ rows }: { rows: { key: string; value: ReactNode }[] }) {
  return (
    <dl className="govuk-summary-list">
      {rows.map((row) => (
        <div className="govuk-summary-list__row" key={row.key}>
          <dt className="govuk-summary-list__key">{row.key}</dt>
          <dd className="govuk-summary-list__value">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}
