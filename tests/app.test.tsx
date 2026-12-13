// @vitest-environment jsdom
import {
  addDays, bundledSnapshot, calculate, countBetween, describe, expect, fillDate, hangingFetch, holidays, it, json, loadFail,
  mockFetch, pickNation, rawHolidays, ready, renderApp, screen, userEvent, vi, waitFor, within, ApiError,
} from "./ui";

const status = () => screen.getByRole("status");

describe("loading the bank holidays", () => {
  it("shows a loading message first, then the form, with a visible data note", async () => {
    let release: (value: typeof holidays) => void = () => {};
    renderApp({ loader: () => new Promise((resolve) => (release = resolve)) });
    expect(screen.getByTestId("loading").textContent).toMatch(/Loading bank holiday data from GOV.UK/);
    expect(status().textContent).toBe("Loading bank holiday data from GOV.UK.");
    expect(screen.queryByRole("button", { name: "Calculate" })).toBeNull();
    release(holidays);
    await screen.findByRole("button", { name: "Calculate" });
    expect(status().textContent).toBe("Bank holiday data loaded from GOV.UK.");
    expect(screen.getByTestId("data-note").textContent).toBe(
      "Bank holiday data: GOV.UK, loaded on 13 December 2026. It covers 1 January 2021 to 31 December 2029.",
    );
    expect(screen.queryByRole("region", { name: "Important" })).toBeNull();
  });

  it("fetches https://www.gov.uk/bank-holidays.json with the real loader", async () => {
    const fetchMock = mockFetch(() => json(rawHolidays));
    renderApp({ loader: undefined });
    await screen.findByRole("button", { name: "Calculate" });
    expect(fetchMock.mock.calls[0][0]).toBe("https://www.gov.uk/bank-holidays.json");
  });

  it("falls back to the saved copy when GOV.UK cannot be reached, says so, and still calculates", async () => {
    const user = userEvent.setup();
    await ready({ loader: loadFail });
    const banner = await screen.findByRole("region", { name: "Important" });
    expect(banner.textContent).toMatch(/We could not load the latest bank holidays/);
    expect(banner.textContent).toMatch(/GOV.UK could not be reached/);
    expect(banner.textContent).toContain(`saved copy of the GOV.UK data from 13 December 2026`);
    expect(status().textContent).toBe("We could not load the latest bank holidays. Using a saved copy from 13 December 2026.");
    expect(screen.getByTestId("data-note").textContent).toMatch(/^Bank holiday data: saved copy of GOV.UK data from 13 December 2026\./);
    expect(bundledSnapshot.fetchedOn).toBe("2026-12-13");
    await countBetween(user, "England and Wales", ["21", "12", "2026"], ["31", "12", "2026"]);
    expect((await screen.findByTestId("result")).textContent).toMatch(/7 working days/);
  });

  it("falls back on an HTTP error, bad data and a timeout, with a reason for each", async () => {
    mockFetch(() => json({}, 503));
    renderApp({ loader: undefined });
    expect((await screen.findByRole("region", { name: "Important" })).textContent).toMatch(/HTTP 503/);
  });

  it("falls back when GOV.UK sends data that is not bank holidays", async () => {
    mockFetch(() => json({ nope: true }));
    renderApp({ loader: undefined });
    expect((await screen.findByRole("region", { name: "Important" })).textContent).toMatch(/format we could not read/);
  });

  it("falls back after the request times out", async () => {
    hangingFetch();
    renderApp({ loader: undefined, timeoutMs: 40 });
    const banner = await screen.findByRole("region", { name: "Important" });
    expect(banner.textContent).toMatch(/did not respond within 0 seconds|did not respond/);
  });

  it("retries, replaces the saved copy with live data, and recalculates the result on screen", async () => {
    const user = userEvent.setup();
    const edited: typeof holidays = JSON.parse(JSON.stringify(holidays));
    // Pretend GOV.UK has since announced an extra bank holiday on Tuesday 29 December 2026.
    edited.nations["england-and-wales"].push({ title: "Extra day", date: "2026-12-29", serial: holidays.nations["england-and-wales"].find((h) => h.date === "2026-12-28")!.serial + 1, notes: "" });
    const loader = vi.fn<(signal: AbortSignal) => Promise<typeof holidays>>().mockRejectedValueOnce(new ApiError("timeout", "slow")).mockResolvedValue(edited);
    await ready({ loader });
    await screen.findByRole("region", { name: "Important" });
    await countBetween(user, "England and Wales", ["21", "12", "2026"], ["31", "12", "2026"]);
    expect((await screen.findByTestId("result")).textContent).toMatch(/7 working days/);
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Important" })).toBeNull());
    expect(status().textContent).toBe("Bank holiday data updated from GOV.UK. Any result below has been recalculated.");
    expect(screen.getByTestId("result").textContent).toMatch(/6 working days/);
    expect(screen.getByTestId("result").textContent).toContain("Extra day");
    expect(screen.getByTestId("data-note").textContent).toMatch(/^Bank holiday data: GOV.UK, loaded on 13 December 2026/);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("keeps the saved copy and the banner when the retry fails too", async () => {
    const user = userEvent.setup();
    const loader = vi.fn(loadFail);
    await ready({ loader });
    await screen.findByRole("region", { name: "Important" });
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(loader).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("button", { name: "Try again" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Important" })).toBeTruthy();
  });

  it("shows 'Trying again' while a retry is running", async () => {
    const user = userEvent.setup();
    let call = 0;
    const loader = (signal: AbortSignal) => {
      call += 1;
      if (call === 1) return Promise.reject(new ApiError("network", "offline"));
      return new Promise<typeof holidays>((_resolve, reject) => signal.addEventListener("abort", () => reject(new ApiError("aborted", "x"))));
    };
    await ready({ loader });
    await user.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Trying again…" })).toBeTruthy();
    expect(status().textContent).toBe("Trying again to load bank holiday data from GOV.UK.");
  });

  it("cancels the request when the page is closed", async () => {
    let signal: AbortSignal | undefined;
    const { unmount } = renderApp({ loader: (s) => ((signal = s), new Promise(() => {})) });
    expect(signal?.aborted).toBe(false);
    unmount();
    expect(signal?.aborted).toBe(true);
  });
});

describe("counting between two dates", () => {
  it("shows the count, the dates, the weekend and holiday totals, and lists the holidays left out", async () => {
    const user = userEvent.setup();
    await ready();
    await countBetween(user, "England and Wales", ["21", "12", "2026"], ["31", "12", "2026"]);
    const result = await screen.findByTestId("result");
    expect(within(result).getByText("7 working days")).toBeTruthy();
    const summary = result.querySelector("dl")!.textContent!;
    expect(summary).toContain("England and Wales");
    expect(summary).toContain("Monday 21 December 2026");
    expect(summary).toContain("Thursday 31 December 2026");
    expect(summary).toMatch(/Weekend days left out2/);
    expect(summary).toMatch(/Bank holidays left out2/);
    const rows = within(result).getAllByRole("row").slice(1);
    expect(rows.map((r) => r.textContent)).toEqual(["Friday 25 December 2026Christmas Day–", "Monday 28 December 2026Boxing DaySubstitute day"]);
    expect(result.querySelector("time")!.getAttribute("datetime")).toBe("2026-12-25");
  });

  it("moves focus to the result heading", async () => {
    const user = userEvent.setup();
    await ready();
    await countBetween(user, "England and Wales", ["7", "12", "2026"], ["11", "12", "2026"]);
    const heading = await screen.findByRole("heading", { level: 2, name: "Result" });
    expect(document.activeElement).toBe(heading);
    expect(within(screen.getByTestId("result")).getByText("5 working days")).toBeTruthy();
  });

  it("says '1 working day' for one and shows an empty holiday list as a sentence", async () => {
    const user = userEvent.setup();
    await ready();
    await countBetween(user, "Scotland", ["7", "12", "2026"], ["7", "12", "2026"]);
    const result = await screen.findByTestId("result");
    expect(within(result).getByText("1 working day")).toBeTruthy();
    expect(result.textContent).toMatch(/No bank holidays in Scotland fall on a weekday in this period/);
    expect(within(result).queryByRole("table")).toBeNull();
  });

  it("counts the same range differently in each nation", async () => {
    const user = userEvent.setup();
    await ready();
    await countBetween(user, "England and Wales", ["30", "3", "2026"], ["10", "4", "2026"]);
    expect(await screen.findByText("8 working days")).toBeTruthy();
    await pickNation(user, "Scotland");
    await calculate(user);
    expect(await screen.findByText("9 working days")).toBeTruthy();
    await pickNation(user, "Northern Ireland");
    await calculate(user);
    expect(await screen.findByText("8 working days")).toBeTruthy();
    expect(screen.getByTestId("result").textContent).toContain("Northern Ireland");
  });

  it("leaves out the start and end dates when their boxes are unticked", async () => {
    const user = userEvent.setup();
    await ready();
    await pickNation(user, "England and Wales");
    await fillDate(user, "start-date", "7", "12", "2026");
    await user.click(screen.getByRole("radio", { name: /between two dates/ }));
    await fillDate(user, "end-date", "11", "12", "2026");
    expect(screen.getByRole("checkbox", { name: "Count the start date" })).toHaveProperty("checked", true);
    await user.click(screen.getByRole("checkbox", { name: "Count the start date" }));
    await calculate(user);
    expect(await screen.findByText("4 working days")).toBeTruthy();
    expect(screen.getByTestId("result").textContent).toMatch(/Monday 7 December 2026 \(not counted\)/);
    await user.click(screen.getByRole("checkbox", { name: "Count the end date" }));
    await calculate(user);
    expect(await screen.findByText("3 working days")).toBeTruthy();
    expect(screen.getByTestId("result").textContent).toMatch(/Tuesday 8 December 2026 to Thursday 10 December 2026/);
  });

  it("explains an empty range", async () => {
    const user = userEvent.setup();
    await ready();
    await pickNation(user, "England and Wales");
    await fillDate(user, "start-date", "7", "12", "2026");
    await user.click(screen.getByRole("radio", { name: /between two dates/ }));
    await fillDate(user, "end-date", "7", "12", "2026");
    await user.click(screen.getByRole("checkbox", { name: "Count the end date" }));
    await calculate(user);
    expect(await screen.findByText("0 working days")).toBeTruthy();
    expect(screen.getByTestId("result").textContent).toMatch(/No days: the start and end dates leave nothing to count/);
  });
});

describe("adding working days", () => {
  it("finds the date, skipping weekends and the bank holidays, and lists them", async () => {
    const user = userEvent.setup();
    await ready();
    await addDays(user, "England and Wales", ["24", "12", "2026"], "4");
    const result = await screen.findByTestId("result");
    expect(result.textContent).toMatch(/4 working days after Thursday 24 December 2026 is/);
    expect(within(result).getByText("Monday 4 January 2027", { selector: "p" })).toBeTruthy();
    expect(within(result).getAllByRole("row").slice(1).map((r) => r.textContent)).toEqual([
      "Friday 25 December 2026Christmas Day–",
      "Monday 28 December 2026Boxing DaySubstitute day",
      "Friday 1 January 2027New Year’s Day–",
    ]);
    expect(result.querySelector("dl")!.textContent).toMatch(/Start date \(not counted\)Thursday 24 December 2026/);
  });

  it("says '1 working day after'", async () => {
    const user = userEvent.setup();
    await ready();
    await addDays(user, "Scotland", ["12", "6", "2026"], "1");
    const result = await screen.findByTestId("result");
    expect(result.textContent).toMatch(/1 working day after Friday 12 June 2026 is/);
    expect(within(result).getByText("Tuesday 16 June 2026", { selector: "p" })).toBeTruthy();
  });
});

describe("dates outside the bank holiday data", () => {
  it.each([
    [["1", "1", "2020"], ["31", "1", "2020"], /start before the dates covered/],
    [["1", "1", "2030"], ["31", "1", "2030"], /end after the dates covered/],
  ])("warns for %j to %j", async (start, end, warning) => {
    const user = userEvent.setup();
    await ready();
    await countBetween(user, "England and Wales", start as [string, string, string], end as [string, string, string]);
    const result = await screen.findByTestId("result");
    expect(result.textContent).toMatch(warning);
    expect(result.textContent).toMatch(/1 January 2021 to 31 December 2029/);
    expect(result.textContent).toMatch(/may be wrong/);
    expect(within(result).getAllByText("Warning").length).toBe(1);
  });

  it("warns that a range spanning both sides starts before and ends after", async () => {
    const user = userEvent.setup();
    await ready();
    await countBetween(user, "Scotland", ["1", "6", "2020"], ["1", "6", "2031"]);
    expect((await screen.findByTestId("result")).textContent).toMatch(/start before and end after the dates covered/);
  });

  it("warns when adding working days runs past the end of the data, even though the start is inside it", async () => {
    const user = userEvent.setup();
    await ready();
    await addDays(user, "England and Wales", ["15", "12", "2029"], "10");
    expect((await screen.findByTestId("result")).textContent).toMatch(/end after the dates covered/);
  });

  it("shows no warning for dates inside the data, including the first and last day", async () => {
    const user = userEvent.setup();
    await ready();
    await countBetween(user, "England and Wales", ["1", "1", "2021"], ["31", "12", "2029"]);
    const result = await screen.findByTestId("result");
    expect(result.textContent).not.toMatch(/may be wrong/);
  });
});

describe("validation and the error summary", () => {
  it("shows a summary, field errors, a page title with 'Error:', and moves focus to the summary", async () => {
    const user = userEvent.setup();
    await ready();
    expect(document.title).toBe("UK working days counter");
    await calculate(user);
    const summary = await screen.findByTestId("error-summary");
    expect(document.activeElement).toBe(summary);
    expect(within(summary).getByRole("heading", { name: "There is a problem" })).toBeTruthy();
    expect(within(summary).getAllByRole("link").map((a) => a.textContent)).toEqual(["Select a nation", "Enter a start date", "Select what you want to work out"]);
    expect(document.title).toBe("Error: UK working days counter");
    expect(screen.getAllByText("Error:").length).toBe(3);
    expect(screen.queryByTestId("result")).toBeNull();
  });

  it("links each error to its field and focuses it", async () => {
    const user = userEvent.setup();
    await ready();
    await calculate(user);
    const summary = await screen.findByTestId("error-summary");
    await user.click(within(summary).getByRole("link", { name: "Enter a start date" }));
    expect(document.activeElement).toBe(document.getElementById("start-date-day"));
    await user.click(within(summary).getByRole("link", { name: "Select a nation" }));
    expect(document.activeElement).toBe(document.getElementById("nation-england-and-wales"));
  });

  it("describes the error on the field with aria-describedby and highlights the part at fault", async () => {
    const user = userEvent.setup();
    await ready();
    await pickNation(user, "Scotland");
    await fillDate(user, "start-date", "", "12", "2026");
    await user.click(screen.getByRole("radio", { name: /between two dates/ }));
    await fillDate(user, "end-date", "31", "2", "2026");
    await calculate(user);
    await screen.findByTestId("error-summary");
    const group = screen.getByRole("group", { name: "Start date" });
    expect(group.getAttribute("aria-describedby")).toBe("start-date-hint start-date-error");
    expect(document.getElementById("start-date-error")!.textContent).toBe("Error: Start date must include a day");
    expect(document.getElementById("start-date-day")!.className).toContain("govuk-input--error");
    expect(document.getElementById("start-date-month")!.className).not.toContain("govuk-input--error");
    expect(screen.getByRole("group", { name: "End date" }).closest(".govuk-form-group--error")).toBeTruthy();
    expect(document.getElementById("end-date-error")!.textContent).toBe("Error: End date must be a real date");
    expect(document.getElementById("end-date-day")!.className).toContain("govuk-input--error");
  });

  it("rejects an end date before the start date", async () => {
    const user = userEvent.setup();
    await ready();
    await countBetween(user, "England and Wales", ["21", "12", "2026"], ["20", "12", "2026"]);
    expect((await screen.findByTestId("error-summary")).textContent).toMatch(/End date must be the same as or after the start date/);
  });

  it.each([
    ["", "Enter the number of working days"],
    ["0", "Number of working days must be 1 or more"],
    ["12.5", "Number of working days must be a whole number, like 10"],
    ["99999", "Number of working days must be 5,000 or fewer"],
  ])("rejects %j working days", async (days, message) => {
    const user = userEvent.setup();
    await ready();
    await pickNation(user, "England and Wales");
    await fillDate(user, "start-date", "7", "12", "2026");
    await user.click(screen.getByRole("radio", { name: /date a number of working days after/ }));
    if (days) await user.type(document.getElementById("days") as HTMLInputElement, days);
    await calculate(user);
    expect((await screen.findByTestId("error-summary")).textContent).toContain(message);
    expect(document.getElementById("days")!.getAttribute("aria-describedby")).toContain("days-error");
  });

  it("clears the errors and the 'Error:' title once the form is valid", async () => {
    const user = userEvent.setup();
    await ready();
    await calculate(user);
    await screen.findByTestId("error-summary");
    await countBetween(user, "England and Wales", ["7", "12", "2026"], ["11", "12", "2026"]);
    await screen.findByTestId("result");
    expect(screen.queryByTestId("error-summary")).toBeNull();
    expect(document.title).toBe("UK working days counter");
  });
});

describe("conditionally revealed fields", () => {
  it("reveals the end date for 'between' and the number for 'add', and links each radio to its fields", async () => {
    const user = userEvent.setup();
    await ready();
    const between = screen.getByRole("radio", { name: /between two dates/ });
    const add = screen.getByRole("radio", { name: /date a number of working days after/ });
    const hidden = (id: string) => document.getElementById(id)!.className.includes("govuk-radios__conditional--hidden");
    expect(between.getAttribute("aria-controls")).toBe("conditional-mode-between");
    expect(add.getAttribute("aria-controls")).toBe("conditional-mode-add");
    expect([hidden("conditional-mode-between"), hidden("conditional-mode-add")]).toEqual([true, true]);
    await user.click(between);
    expect([hidden("conditional-mode-between"), hidden("conditional-mode-add")]).toEqual([false, true]);
    await user.click(add);
    expect([hidden("conditional-mode-between"), hidden("conditional-mode-add")]).toEqual([true, false]);
  });
});

describe("keyboard", () => {
  it("completes and submits the form with the keyboard only", async () => {
    const user = userEvent.setup();
    await ready();
    await user.tab(); // skip link
    expect(document.activeElement?.textContent).toBe("Skip to main content");
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "England and Wales" }));
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: "Scotland" })).toHaveProperty("checked", true);
    await user.tab();
    expect(document.activeElement).toBe(document.getElementById("start-date-day"));
    await user.keyboard("7");
    await user.tab();
    await user.keyboard("12");
    await user.tab();
    await user.keyboard("2026");
    await user.tab();
    await user.keyboard(" ");
    expect(screen.getByRole("radio", { name: /between two dates/ })).toHaveProperty("checked", true);
    await user.tab();
    await user.keyboard("11");
    await user.tab();
    await user.keyboard("12");
    await user.tab();
    await user.keyboard("2026{Enter}");
    expect(await screen.findByText("5 working days")).toBeTruthy();
  });
});

describe("page content", () => {
  it("says it is unofficial, credits the data and links the source", async () => {
    await ready();
    expect(screen.getByText("Unofficial")).toBeTruthy();
    expect(document.body.textContent).toMatch(/It is not a GOV.UK service/);
    expect(screen.getByRole("link", { name: "Open Government Licence v3.0" }).getAttribute("href")).toContain("nationalarchives.gov.uk");
    expect(screen.getByRole("link", { name: "Source code" }).getAttribute("href")).toBe("https://github.com/ottonielmorais2008-rgb/uk-working-days");
    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("UK working days counter");
    expect(bundledSnapshot.data.coverage).toEqual(holidays.coverage);
  });
});
