import type {
  CorrectionDailyPrice,
  CorrectionDataByKind,
  CorrectionKind,
  CorrectionOperation,
  CorrectionRevisionProposal,
  NewCorrectionRequest,
} from "@/models/DataCorrection";
import { measureMessage, parseRevisionDraft, type RevisionDraft } from "./dataCorrectionDetail";

type AnyDataPoint = CorrectionDataByKind[CorrectionKind];

/**
 * A data point a user can report from a chart selection. The original is the stored data point, or null for a missing
 * one; date is the selected date. For a missing data point, storedDates lists the dates that already have a stored data
 * point of that kind, which can only be corrected, not added. lastStoredDate is the security's last stored day:
 * corrections cannot affect later days.
 */
export interface CorrectionReportTarget {
  kind: CorrectionKind;
  date: string;
  original: AnyDataPoint | null;
  storedDates?: readonly string[];
  lastStoredDate?: string | null;
}

const dateOnly = (value: string) => value.slice(0, 10);

const kindNames: Record<CorrectionKind, string> = {
  dailyPrice: "daily price",
  dividendPayout: "dividend payout",
  split: "split",
};

/** The message for adding a data point at a date that already has one; the server uses the same wording. */
export function alreadyStoredMessage(kind: CorrectionKind, date: string): string {
  return `A ${kindNames[kind]} is already stored for ${date}. Report it as a correction (update) instead.`;
}

/** The message for a date after the security's last stored day; the server uses the same wording. */
export function afterLastStoredDayMessage(date: string, lastStoredDate: string): string {
  return `${date} is after the security's last stored day (${lastStoredDate}). Corrections cannot affect days that the automatic updates have not stored yet.`;
}

/**
 * The security's last stored day: the latest date of its stored daily prices (the server tracks the same day), or null
 * without stored prices.
 */
export function lastStoredPriceDate(priceHistory: readonly { date: string }[]): string | null {
  let last: string | null = null;
  for (const price of priceHistory) {
    const day = dateOnly(price.date);
    if (last === null || day > last) last = day;
  }
  return last;
}

const isAfterLastStoredDay = (date: string, lastStoredDate: string | null | undefined): lastStoredDate is string =>
  Boolean(lastStoredDate) && dateOnly(date) > dateOnly(lastStoredDate as string);

/**
 * Whether a date selected in the price history chart can be reported: only dates with a stored daily price. A live price
 * that is not stored yet is out of scope for correction requests.
 */
export function isReportablePriceDate(date: string, priceHistory: readonly { date: string }[]): boolean {
  const day = dateOnly(date);
  return priceHistory.some((candidate) => dateOnly(candidate.date) === day);
}

/**
 * What a user can report for a date selected in the price history chart: the stored daily price of that date, a missing
 * daily price, and, for securities with splits, the split of that date, or a missing split when there is none. Missing
 * data points start at the selected date, which can be edited. A date without a stored daily price (a live price that is
 * not stored yet) offers nothing.
 */
export function priceSelectionReportTargets(
  date: string,
  priceHistory: readonly CorrectionDailyPrice[],
  splits: readonly { date: string; splitRatio: number }[] | null,
): CorrectionReportTarget[] {
  const day = dateOnly(date);
  const price = priceHistory.find((candidate) => dateOnly(candidate.date) === day);
  if (!price) return [];
  const lastStoredDate = lastStoredPriceDate(priceHistory);
  const targets: CorrectionReportTarget[] = [
    {
      kind: "dailyPrice",
      date: day,
      original: { date: day, open: price.open, high: price.high, low: price.low, close: price.close, average: price.average },
      lastStoredDate,
    },
    { kind: "dailyPrice", date: day, original: null, storedDates: priceHistory.map((candidate) => dateOnly(candidate.date)), lastStoredDate },
  ];
  if (splits) {
    const split = splits.find((candidate) => dateOnly(candidate.date) === day);
    targets.push(
      split
        ? { kind: "split", date: day, original: { date: day, splitRatio: split.splitRatio }, lastStoredDate }
        : { kind: "split", date: day, original: null, storedDates: splits.map((candidate) => dateOnly(candidate.date)), lastStoredDate },
    );
  }
  return targets;
}

/**
 * The selected payout, and a missing payout starting at its date (editable). lastStoredDate is the security's last stored
 * day (see lastStoredPriceDate).
 */
export function payoutSelectionReportTargets(
  payout: { payoutDate: string; payoutAmount: number },
  payouts: readonly { payoutDate: string }[],
  lastStoredDate: string | null,
): CorrectionReportTarget[] {
  const day = dateOnly(payout.payoutDate);
  return [
    { kind: "dividendPayout", date: day, original: { payoutDate: day, payoutAmount: payout.payoutAmount }, lastStoredDate },
    { kind: "dividendPayout", date: day, original: null, storedDates: payouts.map((candidate) => dateOnly(candidate.payoutDate)), lastStoredDate },
  ];
}

/** A short name of the reported data point, e.g. for the choice between a daily price and a split. */
export function reportTargetLabel(target: CorrectionReportTarget): string {
  const name = kindNames[target.kind];
  return target.original ? name.charAt(0).toUpperCase() + name.slice(1) : `Missing ${name}`;
}

export type BuiltCorrectionRequest =
  | { ok: true; request: NewCorrectionRequest }
  | { ok: false; errors: string[]; fieldErrors: Record<string, string>; formErrors: string[] };

const dateKey = (kind: CorrectionKind) => (kind === "dividendPayout" ? "payoutDate" : "date");

/**
 * The date field error the server would give a revision (with the same message): a proposed date after the security's
 * last stored day, or an addition at a date that already has a stored data point. Null if the date is fine. storedDates
 * and lastStoredDate come from the request details.
 */
export function revisionDateError(
  proposal: CorrectionRevisionProposal,
  storedDates: readonly string[] | null | undefined,
  lastStoredDate: string | null | undefined,
): Record<string, string> | null {
  if (!proposal.proposedData) return null;
  const key = dateKey(proposal.kind);
  const date = String((proposal.proposedData as unknown as Record<string, string | number>)[key]).slice(0, 10);
  if (isAfterLastStoredDay(date, lastStoredDate)) return { [key]: afterLastStoredDayMessage(date, lastStoredDate) };
  if (proposal.operation !== "add" || !storedDates) return null;
  return storedDates.some((stored) => dateOnly(stored) === date) ? { [key]: alreadyStoredMessage(proposal.kind, date) } : null;
}

/**
 * Builds the request to open, checking the explanation and the proposed values like the server does. The data point date
 * identifies the disputed data point: the stored one's date, or for a missing data point the proposed (editable) date,
 * which must not already have a stored data point.
 */
export function buildNewCorrectionRequest({
  securityId,
  target,
  operation,
  draft,
  explanation,
  maxMessageLength,
  today,
}: {
  securityId: number;
  target: CorrectionReportTarget;
  operation: CorrectionOperation;
  draft: RevisionDraft;
  explanation: string;
  maxMessageLength: number;
  today: string;
}): BuiltCorrectionRequest {
  const parsed = parseRevisionDraft(target.kind, operation, draft, target.original, today);
  const errors = parsed.ok ? [] : [...parsed.errors];
  const fieldErrors = parsed.ok ? {} : { ...parsed.fieldErrors };
  const formErrors = parsed.ok ? [] : [...parsed.formErrors];

  const reportedDateIsAfterLastStoredDay = target.original !== null && isAfterLastStoredDay(target.date, target.lastStoredDate);
  if (reportedDateIsAfterLastStoredDay) {
    const message = afterLastStoredDayMessage(target.date, target.lastStoredDate as string);
    errors.push(message);
    formErrors.push(message);
  }

  const proposedDate = (draft[dateKey(target.kind)] ?? "").trim();
  const proposedDateIsReportedDate = reportedDateIsAfterLastStoredDay && proposedDate === target.date;
  if (operation !== "delete" && !(dateKey(target.kind) in fieldErrors) && !proposedDateIsReportedDate && isAfterLastStoredDay(proposedDate, target.lastStoredDate)) {
    const message = afterLastStoredDayMessage(proposedDate, target.lastStoredDate);
    errors.push(message);
    fieldErrors[dateKey(target.kind)] = message;
  } else if (!target.original && operation === "add" && !(dateKey(target.kind) in fieldErrors) && target.storedDates?.includes(proposedDate)) {
    const message = alreadyStoredMessage(target.kind, proposedDate);
    errors.push(message);
    fieldErrors[dateKey(target.kind)] = message;
  }

  const message = measureMessage(explanation, maxMessageLength);
  const explanationError = message.isEmpty
    ? "Explain what is wrong with the data."
    : message.isOverLimit
      ? `The explanation is ${-message.remaining} characters too long.`
      : null;
  if (explanationError) {
    errors.push(explanationError);
    formErrors.push(explanationError);
  }

  if (!parsed.ok || errors.length > 0) return { ok: false, errors, fieldErrors, formErrors };

  const proposedData = parsed.proposal.proposedData ?? null;
  const dataPointDate = target.original
    ? target.date
    : String((proposedData as unknown as Record<string, string | number>)[dateKey(target.kind)]);
  return {
    ok: true,
    request: {
      kind: target.kind,
      securityId,
      dataPointDate,
      operation,
      explanation: explanation.trim(),
      proposedData,
    } as NewCorrectionRequest,
  };
}
