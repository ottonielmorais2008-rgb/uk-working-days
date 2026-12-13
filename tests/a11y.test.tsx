// @vitest-environment jsdom
import { addDays, calculate, countBetween, describe, expect, it, loadFail, pickNation, ready, renderApp, runAxe, screen, userEvent, ApiError, fillDate } from "./ui";

// axe-core WCAG 2.0 and 2.1 A and AA rules plus best practices, on the rendered DOM in jsdom.
// jsdom has no layout or stylesheet, so colour contrast is checked separately against the live site.

describe("accessibility (axe-core)", () => {
  it("loading", async () => {
    const { container } = renderApp({ loader: () => new Promise(() => {}) });
    expect(await runAxe(container)).toEqual([]);
  });

  it("empty form", async () => {
    const { container } = await ready();
    expect(await runAxe(container)).toEqual([]);
  });

  it("'between' fields revealed", async () => {
    const user = userEvent.setup();
    const { container } = await ready();
    await user.click(screen.getByRole("radio", { name: /between two dates/ }));
    expect(await runAxe(container)).toEqual([]);
  });

  it("'add' field revealed", async () => {
    const user = userEvent.setup();
    const { container } = await ready();
    await user.click(screen.getByRole("radio", { name: /date a number of working days after/ }));
    expect(await runAxe(container)).toEqual([]);
  });

  it("error summary on an empty form", async () => {
    const user = userEvent.setup();
    const { container } = await ready();
    await calculate(user);
    await screen.findByTestId("error-summary");
    expect(await runAxe(container)).toEqual([]);
  });

  it("date and number errors with the fields revealed", async () => {
    const user = userEvent.setup();
    const { container } = await ready();
    await pickNation(user, "Scotland");
    await fillDate(user, "start-date", "31", "2", "2026");
    await user.click(screen.getByRole("radio", { name: /between two dates/ }));
    await fillDate(user, "end-date", "", "1", "");
    await calculate(user);
    await screen.findByTestId("error-summary");
    expect(await runAxe(container)).toEqual([]);

    await user.click(screen.getByRole("radio", { name: /date a number of working days after/ }));
    await user.type(document.getElementById("days") as HTMLInputElement, "abc");
    await calculate(user);
    expect(await runAxe(container)).toEqual([]);
  });

  it("result between two dates, with bank holidays listed", async () => {
    const user = userEvent.setup();
    const { container } = await ready();
    await countBetween(user, "England and Wales", ["21", "12", "2026"], ["31", "12", "2026"]);
    await screen.findByTestId("result");
    expect(await runAxe(container)).toEqual([]);
  });

  it("result with no bank holidays", async () => {
    const user = userEvent.setup();
    const { container } = await ready();
    await countBetween(user, "Scotland", ["7", "12", "2026"], ["11", "12", "2026"]);
    await screen.findByTestId("result");
    expect(await runAxe(container)).toEqual([]);
  });

  it("result of adding working days", async () => {
    const user = userEvent.setup();
    const { container } = await ready();
    await addDays(user, "Northern Ireland", ["10", "3", "2026"], "10");
    await screen.findByTestId("result");
    expect(await runAxe(container)).toEqual([]);
  });

  it("result with the outside-the-data warning", async () => {
    const user = userEvent.setup();
    const { container } = await ready();
    await countBetween(user, "England and Wales", ["1", "6", "2020"], ["1", "6", "2031"]);
    await screen.findByTestId("result");
    expect(await runAxe(container)).toEqual([]);
  });

  it("fallback banner with the saved copy", async () => {
    const { container } = await ready({ loader: loadFail });
    await screen.findByRole("region", { name: "Important" });
    expect(await runAxe(container)).toEqual([]);
  });

  it("fallback banner with a result", async () => {
    const user = userEvent.setup();
    const { container } = await ready({ loader: loadFail });
    await screen.findByRole("region", { name: "Important" });
    await countBetween(user, "England and Wales", ["21", "12", "2026"], ["31", "12", "2026"]);
    await screen.findByTestId("result");
    expect(await runAxe(container)).toEqual([]);
  });

  it("retrying", async () => {
    const user = userEvent.setup();
    let calls = 0;
    const loader = (signal: AbortSignal) => {
      calls += 1;
      if (calls === 1) return Promise.reject(new ApiError("network", "x"));
      return new Promise<never>((_resolve, reject) => signal.addEventListener("abort", () => reject(new ApiError("aborted", "x"))));
    };
    const { container } = await ready({ loader });
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    await screen.findByRole("button", { name: "Trying again…" });
    expect(await runAxe(container)).toEqual([]);
  });
});
