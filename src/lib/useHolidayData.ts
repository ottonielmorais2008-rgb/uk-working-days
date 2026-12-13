import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { describeError, isAbort } from "./errors";
import { fetchBankHolidays, parseBankHolidays, type BankHolidays } from "./holidays";
import { DEFAULT_TIMEOUT_MS } from "./http";
import snapshotFile from "../data/bank-holidays-snapshot.json";

/** The copy of the GOV.UK data saved in this repository, used when the live data cannot be loaded. */
export interface Snapshot {
  data: BankHolidays;
  /** ISO date the copy was saved. */
  fetchedOn: string;
}

export const bundledSnapshot: Snapshot = { data: parseBankHolidays(snapshotFile.data), fetchedOn: snapshotFile.fetchedOn };

const systemNow = () => new Date();

export type Loader = (signal: AbortSignal) => Promise<BankHolidays>;

export type HolidayState =
  | { phase: "loading" }
  | { phase: "live"; data: BankHolidays; loadedAt: Date; updated: boolean }
  | { phase: "fallback"; data: BankHolidays; fetchedOn: string; reason: string; retrying: boolean };

export interface UseHolidayData {
  state: HolidayState;
  retry: () => void;
}

/**
 * Load the live bank holidays once. If that fails, fall back to the bundled snapshot and keep it on screen
 * while a retry runs. A new request always cancels the one before it.
 */
export function useHolidayData({ loader: customLoader, snapshot = bundledSnapshot, now = systemNow, timeoutMs = DEFAULT_TIMEOUT_MS }: {
  loader?: Loader;
  snapshot?: Snapshot;
  now?: () => Date;
  timeoutMs?: number;
} = {}): UseHolidayData {
  const loader = useMemo<Loader>(() => customLoader ?? ((signal) => fetchBankHolidays({ signal, timeoutMs })), [customLoader, timeoutMs]);
  const [state, setState] = useState<HolidayState>({ phase: "loading" });
  const request = useRef<AbortController | null>(null);

  const load = useCallback(
    async (isRetry: boolean) => {
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      if (isRetry) {
        setState((current) => (current.phase === "fallback" ? { ...current, retrying: true } : current));
      }
      try {
        const data = await loader(controller.signal);
        if (controller.signal.aborted) return;
        setState({ phase: "live", data, loadedAt: now(), updated: isRetry });
      } catch (error) {
        if (isAbort(error) || controller.signal.aborted) return;
        setState({ phase: "fallback", data: snapshot.data, fetchedOn: snapshot.fetchedOn, reason: describeError(error, timeoutMs), retrying: false });
      }
    },
    [loader, snapshot, now, timeoutMs],
  );

  useEffect(() => {
    void load(false);
    return () => request.current?.abort();
  }, [load]);

  return { state, retry: () => void load(true) };
}
