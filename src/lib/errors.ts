export type ApiErrorKind = "network" | "timeout" | "http" | "parse" | "aborted";

export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;

  constructor(kind: ApiErrorKind, message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
  }
}

export const isAbort = (error: unknown) => error instanceof ApiError && error.kind === "aborted";

/** A short, plain-English reason, used inside a sentence such as "We could not load the latest bank holidays: …". */
export function describeError(error: unknown, timeoutMs: number): string {
  if (!(error instanceof ApiError)) return "something went wrong";
  switch (error.kind) {
    case "network":
      return "GOV.UK could not be reached";
    case "timeout":
      return `GOV.UK did not respond within ${Math.round(timeoutMs / 1000)} seconds`;
    case "parse":
      return "GOV.UK sent data in a format we could not read";
    case "aborted":
      return "the request was cancelled";
    case "http":
      return `GOV.UK answered with an error (HTTP ${error.status ?? "unknown"})`;
  }
}
