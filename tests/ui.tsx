import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App, type AppProps } from "../src/App";
import { ApiError } from "../src/lib/errors";
import type { BankHolidays } from "../src/lib/holidays";
import { bundledSnapshot } from "../src/lib/useHolidayData";
import { hangingFetch, holidays, json, mockFetch, rawHolidays, runAxe } from "./helpers";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

export const NOW = () => new Date("2026-12-13T14:00:00Z");
export const loadOk = async () => holidays;
export const loadFail = async (): Promise<BankHolidays> => {
  throw new ApiError("network", "offline");
};

export type User = ReturnType<typeof userEvent.setup>;
export const renderApp = (props: AppProps = {}) => render(<App loader={loadOk} now={NOW} {...props} />);

export async function ready(props: AppProps = {}) {
  const view = renderApp(props);
  await screen.findByRole("button", { name: "Calculate" });
  return view;
}

export async function fillDate(user: User, prefix: "start-date" | "end-date", day: string, month: string, year: string) {
  for (const [part, value] of [["day", day], ["month", month], ["year", year]]) {
    const input = document.getElementById(`${prefix}-${part}`) as HTMLInputElement;
    await user.clear(input);
    if (value) await user.type(input, value);
  }
}

export const pickNation = (user: User, name: string | RegExp) => user.click(screen.getByRole("radio", { name }));
export const calculate = (user: User) => user.click(screen.getByRole("button", { name: "Calculate" }));

export async function countBetween(user: User, nation: string, start: [string, string, string], end: [string, string, string]) {
  await pickNation(user, nation);
  await fillDate(user, "start-date", ...start);
  await user.click(screen.getByRole("radio", { name: /number of working days between two dates/ }));
  await fillDate(user, "end-date", ...end);
  await calculate(user);
}

export async function addDays(user: User, nation: string, start: [string, string, string], days: string) {
  await pickNation(user, nation);
  await fillDate(user, "start-date", ...start);
  await user.click(screen.getByRole("radio", { name: /date a number of working days after/ }));
  await user.type(document.getElementById("days") as HTMLInputElement, days);
  await calculate(user);
}

export { cleanup, render, screen, waitFor, within, userEvent, describe, expect, it, vi, ApiError, bundledSnapshot, hangingFetch, holidays, json, mockFetch, rawHolidays, runAxe };
