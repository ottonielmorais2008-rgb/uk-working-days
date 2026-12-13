import axe from "axe-core";
import { vi } from "vitest";
import snapshot from "../src/data/bank-holidays-snapshot.json";
import { parseBankHolidays, type BankHolidays, type Nation } from "../src/lib/holidays";
import { calendarFor } from "../src/lib/workingdays";

/** The real GOV.UK data, as saved in the repository. */
export const rawHolidays = snapshot.data;
export const holidays: BankHolidays = parseBankHolidays(rawHolidays);
export const calendar = (nation: Nation) => calendarFor(holidays, nation);

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

export async function runAxe(_container?: HTMLElement) {
  // The whole document is checked so that landmark rules see the page structure. Title and language are set here because
  // jsdom does not load index.html; layout-dependent rules such as colour contrast are checked on the live site instead.
  document.documentElement.lang = "en";
  document.title = "UK working days counter";
  const results = await axe.run(document, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] },
  });
  return results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(" ")).join(" | ")})`);
}

export function mockFetch(handler: (url: string) => Response | Promise<Response>) {
  const fetchMock = vi.fn(async (input: string) => handler(String(input)));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export function hangingFetch() {
  const fetchMock = vi.fn(
    (_input: string, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
