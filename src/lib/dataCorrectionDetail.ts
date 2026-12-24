import type {
  CorrectionDataByKind,
  CorrectionKind,
  CorrectionMessage,
  CorrectionOperation,
  CorrectionRequestDetail,
  CorrectionRevision,
  CorrectionRevisionProposal,
  CorrectionStatus,
} from "@/models/DataCorrection";

/** Any revision, regardless of the market data kind. */
export type AnyCorrectionRevision = CorrectionRevision<CorrectionDataByKind[CorrectionKind]>;

type AnyDataPoint = CorrectionDataByKind[CorrectionKind];

export interface CorrectionField {
  key: string;
  label: string;
  /** A ratio is a split ratio: new shares per old share, entered as "2:1" or as a decimal. */
  type: "date" | "number" | "ratio";
}

/** The fields of each market data kind, in display order. The first field is always the date. */
export const correctionFields: Record<CorrectionKind, readonly CorrectionField[]> = {
  dailyPrice: [
    { key: "date", label: "Date", type: "date" },
    { key: "open", label: "Open", type: "number" },
    { key: "high", label: "High", type: "number" },
    { key: "low", label: "Low", type: "number" },
    { key: "close", label: "Close", type: "number" },
    { key: "average", label: "Average", type: "number" },
  ],
  dividendPayout: [
    { key: "payoutDate", label: "Payout date", type: "date" },
    { key: "payoutAmount", label: "Amount", type: "number" },
  ],
  split: [
    { key: "date", label: "Date", type: "date" },
    { key: "splitRatio", label: "Ratio", type: "ratio" },
  ],
};

const fieldValue = (data: AnyDataPoint | null, key: string): string | number | null =>
  data ? ((data as unknown as Record<string, string | number>)[key] ?? null) : null;

export interface FieldComparison extends CorrectionField {
  original: string | number | null;
  proposed: string | number | null;
  isChanged: boolean;
}

/**
 * Compares a proposal with the original field by field. A missing original (an addition) or a missing proposal (a
 * deletion) marks every field as changed.
 */
export function compareDataPoints(kind: CorrectionKind, original: AnyDataPoint | null, proposed: AnyDataPoint | null): FieldComparison[] {
  return correctionFields[kind].map((field) => {
    const originalValue = fieldValue(original, field.key);
    const proposedValue = fieldValue(proposed, field.key);
    return {
      ...field,
      original: originalValue,
      proposed: proposedValue,
      isChanged: original === null || proposed === null || originalValue !== proposedValue,
    };
  });
}

const hasSameValues = (left: AnyDataPoint, right: AnyDataPoint): boolean => {
  const leftValues = left as unknown as Record<string, string | number>;
  const rightValues = right as unknown as Record<string, string | number>;
  const keys = new Set([...Object.keys(leftValues), ...Object.keys(rightValues)]);
  return [...keys].every((key) => leftValues[key] === rightValues[key]);
};

/**
 * The column label for the data point a revision is compared with: its base data (the stored data point when it was
 * made). That is the original unless the stored data changed in between, e.g. after a split rescaled it.
 */
export function revisionBaseLabel(
  original: AnyDataPoint | null,
  revision: { baseData?: AnyDataPoint | null },
): "Original" | "Stored when revised" {
  const base = revision.baseData ?? null;
  return base === null || original === null || hasSameValues(base, original) ? "Original" : "Stored when revised";
}

/** Missing data can only be added; existing data can only be updated or deleted. */
export function allowedOperations(hasOriginal: boolean): CorrectionOperation[] {
  return hasOriginal ? ["update", "delete"] : ["add"];
}

export function latestRevision<T extends { number: number }>(revisions: readonly T[]): T | null {
  return revisions.reduce<T | null>((latest, revision) => (latest === null || revision.number > latest.number ? revision : latest), null);
}

export type CorrectionTrailItem =
  | { type: "message"; key: string; createdAt: string; message: CorrectionMessage }
  | { type: "revision"; key: string; createdAt: string; revision: AnyCorrectionRevision };

const timeOf = (iso: string) => {
  const time = Date.parse(iso);
  return Number.isNaN(time) ? 0 : time;
};

/**
 * Interleaves messages and revisions, newest first. At the same instant a message counts as newer than a revision,
 * because the server appends the explanation after the revision it explains; otherwise ids and numbers decide.
 */
export function buildCorrectionTrail(messages: readonly CorrectionMessage[], revisions: readonly AnyCorrectionRevision[]): CorrectionTrailItem[] {
  const items: CorrectionTrailItem[] = [
    ...messages.map((message) => ({ type: "message" as const, key: `message-${message.id}`, createdAt: message.createdAt, message })),
    ...revisions.map((revision) => ({ type: "revision" as const, key: `revision-${revision.number}`, createdAt: revision.createdAt, revision })),
  ];
  const tieBreaker = (item: CorrectionTrailItem) => (item.type === "message" ? item.message.id : item.revision.number);
  return items.sort(
    (first, second) =>
      timeOf(second.createdAt) - timeOf(first.createdAt)
      || (first.type === second.type ? 0 : first.type === "message" ? -1 : 1)
      || tieBreaker(second) - tieBreaker(first),
  );
}

/** Revisions offered for approval: the fix candidate pinned at the top, then the others newest first. */
export function orderApprovalOptions<T extends { number: number }>(revisions: readonly T[], fixCandidateNumber: number | null): T[] {
  return [...revisions].sort((first, second) => {
    if (first.number === fixCandidateNumber) return -1;
    if (second.number === fixCandidateNumber) return 1;
    return second.number - first.number;
  });
}

/** Approving the requester's own proposal approves the request as is; any other revision approves it with changes. */
export function approvalOutcome(revision: Pick<AnyCorrectionRevision, "isByRequester">): Extract<CorrectionStatus, "approved" | "approvedWithChanges"> {
  return revision.isByRequester ? "approved" : "approvedWithChanges";
}

export interface MessageLength {
  /** Characters after trimming, as counted by the server. */
  length: number;
  remaining: number;
  isEmpty: boolean;
  isOverLimit: boolean;
}

export function measureMessage(text: string, maxLength: number): MessageLength {
  const length = text.trim().length;
  return { length, remaining: maxLength - length, isEmpty: length === 0, isOverLimit: length > maxLength };
}

/** Form values of a proposed data point, keyed by field. */
export type RevisionDraft = Record<string, string>;

const DECIMAL_INPUT = /^(\d+([.,]\d*)?|[.,]\d+)$/;

/**
 * Parses a decimal typed by the user, e.g. "12.5", "12,5" or ".5". Thousands separators, signs and exponents are not
 * accepted, so an input can never silently mean something else. Returns null for anything that is not such a number.
 */
export function parseDecimalInput(raw: string): number | null {
  const text = raw.trim();
  if (!DECIMAL_INPUT.test(text)) return null;
  const value = Number(text.replace(",", "."));
  return Number.isFinite(value) ? value : null;
}

/**
 * Formats a stored number for a decimal input: plain digits with a dot, without float artifacts such as
 * 0.30000000000000004 and without exponent notation.
 */
export function formatDecimalInput(value: number): string {
  if (!Number.isFinite(value)) return "";
  const rounded = Number(value.toPrecision(15));
  const text = String(rounded);
  if (!/e/i.test(text)) return text;
  return rounded.toFixed(20).replace(/\.?0+$/, "");
}

/**
 * Parses a split ratio typed as "N:M" (N new shares for M old ones, e.g. "2:1" → 2, reverse split "1:10" → 0.1, "3:2" →
 * 1.5) or as a plain decimal ("2", "0.5"), matching how stored ratios are interpreted (prices before the split are
 * divided by the ratio). Both parts must be positive decimals. Returns null otherwise.
 */
export function parseSplitRatioInput(raw: string): number | null {
  const parts = raw.split(":");
  if (parts.length === 1) return parseDecimalInput(raw);
  if (parts.length !== 2) return null;
  const newShares = parseDecimalInput(parts[0]);
  const oldShares = parseDecimalInput(parts[1]);
  if (newShares === null || oldShares === null || newShares <= 0 || oldShares <= 0) return null;
  const ratio = newShares / oldShares;
  return Number.isFinite(ratio) ? ratio : null;
}

const MAX_RATIO_TERM = 1000;

/**
 * Shows a split ratio as "N:M" when small whole numbers express it exactly (2 → "2:1", 0.1 → "1:10", 1.5 → "3:2"),
 * otherwise as a decimal. "Exactly" means N / M yields the very same number, so a ratio that is merely close to a
 * fraction (e.g. 1.0000000005, which must not read as the no-op "1:1") keeps its decimal form.
 */
export function formatSplitRatio(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return formatDecimalInput(ratio);
  for (let oldShares = 1; oldShares <= MAX_RATIO_TERM; oldShares++) {
    const newShares = Math.round(ratio * oldShares);
    if (newShares >= 1 && newShares <= MAX_RATIO_TERM && newShares / oldShares === ratio)
      return `${newShares}:${oldShares}`;
  }
  return formatDecimalInput(ratio);
}

export function draftFromDataPoint(kind: CorrectionKind, data: AnyDataPoint | null, fallbackDate: string): RevisionDraft {
  return Object.fromEntries(
    correctionFields[kind].map((field) => {
      const value = fieldValue(data, field.key);
      if (value === null) return [field.key, field.type === "date" ? fallbackDate : ""];
      if (field.type === "ratio") return [field.key, formatSplitRatio(Number(value))];
      return [field.key, field.type === "number" ? formatDecimalInput(Number(value)) : String(value)];
    }),
  );
}

/** Field errors after the user changed the draft: the errors of edited fields are cleared, the others stay. */
export function withoutEditedFieldErrors(
  fieldErrors: Readonly<Record<string, string>>,
  previous: RevisionDraft,
  next: RevisionDraft,
): Record<string, string> {
  return Object.fromEntries(Object.entries(fieldErrors).filter(([key]) => previous[key] === next[key]));
}

export type ParsedRevision =
  | { ok: true; proposal: CorrectionRevisionProposal }
  | {
      ok: false;
      /** Every problem as a full sentence, in field order. */
      errors: string[];
      /** Problems of single fields, keyed by field, for inline display. */
      fieldErrors: Record<string, string>;
      /** Problems that concern the whole proposal rather than one field. */
      formErrors: string[];
    };

/**
 * Turns the form into a proposal, checking what the server checks: complete values, no future dates, positive numbers,
 * a consistent daily price range, a split ratio other than 1, and an actual change compared to the original.
 */
export function parseRevisionDraft(
  kind: CorrectionKind,
  operation: CorrectionOperation,
  draft: RevisionDraft,
  original: AnyDataPoint | null,
  today: string,
): ParsedRevision {
  if (operation === "delete") return { ok: true, proposal: { kind, operation, proposedData: null } as CorrectionRevisionProposal };

  const errors: string[] = [];
  const fieldErrors: Record<string, string> = {};
  const formErrors: string[] = [];
  const failField = (key: string, sentence: string, short: string) => {
    errors.push(sentence);
    if (!(key in fieldErrors)) fieldErrors[key] = short;
  };
  const failForm = (sentence: string) => {
    errors.push(sentence);
    formErrors.push(sentence);
  };

  const data: Record<string, string | number> = {};
  for (const field of correctionFields[kind]) {
    const raw = (draft[field.key] ?? "").trim();
    if (field.type === "date") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(`${raw}T00:00:00Z`)))
        failField(field.key, `${field.label}: enter a valid date.`, "Enter a valid date.");
      else if (raw > today) failField(field.key, `${field.label}: the date must not be in the future.`, "The date must not be in the future.");
      data[field.key] = raw;
    } else if (field.type === "ratio") {
      const value = parseSplitRatioInput(raw);
      if (value === null)
        failField(field.key, `${field.label}: enter a ratio such as 2:1 or 1:10, or a decimal such as 0.5.`, "Enter a ratio such as 2:1 or 1:10, or a decimal such as 0.5.");
      else if (value <= 0) failField(field.key, `${field.label}: must be greater than 0.`, "Must be greater than 0.");
      data[field.key] = value ?? Number.NaN;
    } else {
      const value = parseDecimalInput(raw);
      if (value === null) failField(field.key, `${field.label}: enter a decimal number such as 12.5.`, "Enter a decimal number such as 12.5.");
      else if (value <= 0) failField(field.key, `${field.label}: must be greater than 0.`, "Must be greater than 0.");
      data[field.key] = value ?? Number.NaN;
    }
  }

  if (errors.length === 0 && kind === "dailyPrice") {
    const { open, high, low, close, average } = data as Record<string, number>;
    if (low > high) failField("low", "Low must not be greater than high.", "Must not be greater than high.");
    else {
      for (const [key, label, value] of [["open", "Open", open], ["close", "Close", close], ["average", "Average", average]] as const) {
        if (value < low || value > high) failField(key, `${label} must be between low and high.`, "Must be between low and high.");
      }
    }
  }
  if (errors.length === 0 && kind === "split" && data.splitRatio === 1)
    failField("splitRatio", "A split ratio of 1 does not change anything.", "A ratio of 1 does not change anything.");
  if (errors.length === 0 && original && compareDataPoints(kind, original, data as unknown as AnyDataPoint).every((field) => !field.isChanged))
    failForm("The proposal is identical to the original data.");

  return errors.length > 0
    ? { ok: false, errors, fieldErrors, formErrors }
    : { ok: true, proposal: { kind, operation, proposedData: data } as unknown as CorrectionRevisionProposal };
}

/** The current proposal of a request: its latest revision. */
export function currentProposal(detail: CorrectionRequestDetail): AnyCorrectionRevision | null {
  return latestRevision(detail.revisions as readonly AnyCorrectionRevision[]);
}

/** The revision a request is summarized by: the approved one once approved, otherwise the current proposal. */
export function shownRevision(detail: Pick<CorrectionRequestDetail, "revisions" | "approvedRevisionNumber">): AnyCorrectionRevision | null {
  const revisions = detail.revisions as readonly AnyCorrectionRevision[];
  return revisions.find((revision) => revision.number === detail.approvedRevisionNumber) ?? latestRevision(revisions);
}
