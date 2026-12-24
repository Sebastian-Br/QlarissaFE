import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/dataCorrectionDetail.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const {
  revisionBaseLabel,
  compareDataPoints,
  allowedOperations,
  buildCorrectionTrail,
  orderApprovalOptions,
  approvalOutcome,
  measureMessage,
  draftFromDataPoint,
  parseRevisionDraft,
  parseDecimalInput,
  formatDecimalInput,
  withoutEditedFieldErrors,
  parseSplitRatioInput,
  formatSplitRatio,
  shownRevision,
} = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

const author = { displayName: "Alex", isDeleted: false, isCurrentUser: false };
const revision = (number, createdAt, overrides = {}) => ({
  number, author, isByRequester: number === 1, createdAt, operation: "update", proposedData: null, ...overrides,
});
const message = (id, createdAt) => ({ id, author, createdAt, text: `m${id}` });

test("comparison marks changed fields; additions and deletions change every field", () => {
  const original = { date: "2025-01-07", splitRatio: 2 };
  assert.deepEqual(
    compareDataPoints("split", original, { date: "2025-01-08", splitRatio: 2 }).map((field) => [field.key, field.isChanged]),
    [["date", true], ["splitRatio", false]],
  );
  assert.ok(compareDataPoints("split", null, original).every((field) => field.isChanged && field.original === null));
  assert.ok(compareDataPoints("split", original, null).every((field) => field.isChanged && field.proposed === null));
});

test("missing data can only be added, existing data updated or deleted", () => {
  assert.deepEqual(allowedOperations(false), ["add"]);
  assert.deepEqual(allowedOperations(true), ["update", "delete"]);
});

test("the trail is newest first and puts the explanation above the revision it explains", () => {
  const opened = "2026-12-01T10:00:00Z";
  const trail = buildCorrectionTrail(
    [message(1, opened), message(2, "2026-12-02T10:00:00Z"), message(3, "2026-12-04T10:00:00Z")],
    [revision(1, opened), revision(2, "2026-12-03T10:00:00Z")],
  );
  assert.deepEqual(trail.map((item) => item.key), ["message-3", "revision-2", "message-2", "message-1", "revision-1"]);
});

test("a request is summarized by its approved revision, otherwise its latest one", () => {
  const revisions = [revision(1, "a"), revision(2, "b"), revision(3, "c")];
  assert.equal(shownRevision({ revisions, approvedRevisionNumber: 2 }).number, 2);
  assert.equal(shownRevision({ revisions, approvedRevisionNumber: null }).number, 3);
  assert.equal(shownRevision({ revisions: [], approvedRevisionNumber: null }), null);
});

test("approval options pin the fix candidate, then list newest first", () => {
  const revisions = [revision(1, "a"), revision(2, "b"), revision(3, "c"), revision(4, "d")];
  assert.deepEqual(orderApprovalOptions(revisions, 2).map((item) => item.number), [2, 4, 3, 1]);
  assert.deepEqual(orderApprovalOptions(revisions, null).map((item) => item.number), [4, 3, 2, 1]);
  assert.deepEqual(revisions.map((item) => item.number), [1, 2, 3, 4], "the input is not reordered");
});

test("approving the requester's proposal approves as is, otherwise with changes", () => {
  assert.equal(approvalOutcome({ isByRequester: true }), "approved");
  assert.equal(approvalOutcome({ isByRequester: false }), "approvedWithChanges");
});

test("messages are measured after trimming", () => {
  assert.deepEqual(measureMessage("  hello  ", 5), { length: 5, remaining: 0, isEmpty: false, isOverLimit: false });
  assert.equal(measureMessage("   ", 5).isEmpty, true);
  assert.equal(measureMessage("123456", 5).isOverLimit, true);
});

test("drafts are prefilled from the data point, or with the fallback date for a missing one", () => {
  assert.deepEqual(draftFromDataPoint("dividendPayout", { payoutDate: "2026-03-02", payoutAmount: 1.25 }, "2026-12-24"), {
    payoutDate: "2026-03-02",
    payoutAmount: "1.25",
  });
  assert.deepEqual(draftFromDataPoint("split", null, "2025-01-07"), { date: "2025-01-07", splitRatio: "" });
});

test("revision drafts are validated like the server does", () => {
  const today = "2026-12-24";
  const original = { date: "2026-12-18", open: 10, high: 12, low: 9, close: 11, average: 10.5 };
  const draft = { date: "2026-12-18", open: "10", high: "12", low: "9", close: "11", average: "10.5" };

  assert.deepEqual(parseRevisionDraft("dailyPrice", "update", draft, original, today).errors, ["The proposal is identical to the original data."]);
  const valid = parseRevisionDraft("dailyPrice", "update", { ...draft, close: "11.5" }, original, today);
  assert.equal(valid.ok, true);
  assert.deepEqual(valid.proposal, { kind: "dailyPrice", operation: "update", proposedData: { ...original, close: 11.5 } });

  assert.deepEqual(parseRevisionDraft("dailyPrice", "update", { ...draft, low: "13" }, original, today).errors, ["Low must not be greater than high."]);
  assert.deepEqual(parseRevisionDraft("dailyPrice", "update", { ...draft, open: "20" }, original, today).errors, ["Open must be between low and high."]);
  assert.deepEqual(parseRevisionDraft("split", "add", { date: "2026-12-25", splitRatio: "0" }, null, today).errors, [
    "Date: the date must not be in the future.",
    "Ratio: must be greater than 0.",
  ]);
  assert.deepEqual(parseRevisionDraft("split", "add", { date: "2026-01-07", splitRatio: "1" }, null, today).errors, ["A split ratio of 1 does not change anything."]);
  assert.deepEqual(parseRevisionDraft("split", "update", { date: "", splitRatio: "x" }, null, today).errors, [
    "Date: enter a valid date.",
    "Ratio: enter a ratio such as 2:1 or 1:10, or a decimal such as 0.5.",
  ]);
  assert.deepEqual(parseRevisionDraft("split", "delete", {}, original, today), { ok: true, proposal: { kind: "split", operation: "delete", proposedData: null } });
});

test("split ratios are entered as new:old shares or decimals, like the stored ratios (2 = 2-for-1)", () => {
  assert.equal(parseSplitRatioInput("2:1"), 2);
  assert.equal(parseSplitRatioInput(" 3 : 2 "), 1.5);
  assert.equal(parseSplitRatioInput("1:10"), 0.1);
  assert.equal(parseSplitRatioInput("1,5:1"), 1.5);
  assert.equal(parseSplitRatioInput("0.5"), 0.5);
  assert.equal(parseSplitRatioInput("1:3"), 1 / 3);
  for (const invalid of ["", "2:", ":1", "0:1", "2:0", "-2:1", "2:1:1", "2/1", "a:b"]) assert.equal(parseSplitRatioInput(invalid), null, invalid);

  const today = "2026-12-24";
  assert.deepEqual(parseRevisionDraft("split", "add", { date: "2026-01-07", splitRatio: "1:1" }, null, today).fieldErrors, {
    splitRatio: "A ratio of 1 does not change anything.",
  });
  assert.deepEqual(parseRevisionDraft("split", "add", { date: "2026-01-07", splitRatio: "0:1" }, null, today).fieldErrors, {
    splitRatio: "Enter a ratio such as 2:1 or 1:10, or a decimal such as 0.5.",
  });
  assert.deepEqual(parseRevisionDraft("split", "add", { date: "2026-01-07", splitRatio: "1:10" }, null, today).proposal.proposedData, {
    date: "2026-01-07",
    splitRatio: 0.1,
  });
  assert.deepEqual(
    parseRevisionDraft("split", "update", { date: "2026-01-07", splitRatio: "2:1" }, { date: "2026-01-07", splitRatio: 2 }, today).formErrors,
    ["The proposal is identical to the original data."],
  );
});

test("split ratios are shown as new:old shares when small whole numbers express them exactly", () => {
  assert.deepEqual([2, 0.1, 1.5, 0.5, 10, 1 / 3, 0.75].map(formatSplitRatio), ["2:1", "1:10", "3:2", "1:2", "10:1", "1:3", "3:4"]);
  assert.equal(formatSplitRatio(Math.PI), "3.14159265358979");
  // Close to, but not exactly, a simple fraction: never shown as N:M, in particular not as the no-op "1:1".
  assert.equal(formatSplitRatio(1.0000000005), "1.0000000005");
  assert.equal(formatSplitRatio(2.000000001), "2.000000001");
  assert.equal(formatSplitRatio(0.1 + 0.2), "0.3");
  assert.equal(draftFromDataPoint("split", { date: "2025-01-07", splitRatio: 1.5 }, "x").splitRatio, "3:2");
});

test("decimal inputs accept a dot or comma and keep full precision, but nothing ambiguous", () => {
  assert.equal(parseDecimalInput(" 12.5 "), 12.5);
  assert.equal(parseDecimalInput("12,5"), 12.5);
  assert.equal(parseDecimalInput(".5"), 0.5);
  assert.equal(parseDecimalInput("10."), 10);
  assert.equal(parseDecimalInput("0.123456789012345"), 0.123456789012345);
  for (const invalid of ["", "1,234.5", "1.2.3", "-1", "+1", "1e3", "abc", "12 5"]) assert.equal(parseDecimalInput(invalid), null, invalid);
});

test("prefilled decimals show no float artifacts or exponents", () => {
  assert.equal(formatDecimalInput(0.1 + 0.2), "0.3");
  assert.equal(formatDecimalInput(62.330000000000005), "62.33");
  assert.equal(formatDecimalInput(4), "4");
  assert.equal(formatDecimalInput(0.0000001), "0.0000001");
  assert.equal(formatDecimalInput(123456.789), "123456.789");
  assert.deepEqual(draftFromDataPoint("dividendPayout", { payoutDate: "2025-01-07", payoutAmount: 0.1 + 0.2 }, "x"), { payoutDate: "2025-01-07", payoutAmount: "0.3" });
});

test("value problems are reported at their field, whole-proposal problems separately", () => {
  const today = "2026-12-24";
  const original = { date: "2026-12-18", open: 10, high: 12, low: 9, close: 11, average: 10.5 };
  const draft = { date: "2026-12-18", open: "10", high: "12", low: "9", close: "11", average: "10.5" };
  const outOfRange = parseRevisionDraft("dailyPrice", "update", { ...draft, open: "20", close: "1,2,3" }, original, today);
  assert.deepEqual(outOfRange.fieldErrors, { close: "Enter a decimal number such as 12.5." });
  const range = parseRevisionDraft("dailyPrice", "update", { ...draft, open: "20" }, original, today);
  assert.deepEqual(range.fieldErrors, { open: "Must be between low and high." });
  assert.deepEqual(range.formErrors, []);
  const identical = parseRevisionDraft("dailyPrice", "update", draft, original, today);
  assert.deepEqual(identical.fieldErrors, {});
  assert.deepEqual(identical.formErrors, ["The proposal is identical to the original data."]);
  const precise = parseRevisionDraft("dividendPayout", "add", { payoutDate: "2026-03-02", payoutAmount: "0,123456789" }, null, today);
  assert.deepEqual(precise.proposal.proposedData, { payoutDate: "2026-03-02", payoutAmount: 0.123456789 });
});

test("editing a field clears only that field's error", () => {
  assert.deepEqual(
    withoutEditedFieldErrors({ open: "a", close: "b" }, { open: "1", close: "2" }, { open: "1.5", close: "2" }),
    { close: "b" },
  );
});

test("a revision is compared with its base data, labelled as such only when it differs from the original", () => {
  const original = { payoutDate: "2024-03-01", payoutAmount: 2 };
  assert.equal(revisionBaseLabel(original, { baseData: { payoutDate: "2024-03-01", payoutAmount: 2 } }), "Original");
  assert.equal(revisionBaseLabel(original, {}), "Original", "legacy revisions without base data use the original");
  assert.equal(revisionBaseLabel(original, { baseData: { payoutDate: "2024-03-01", payoutAmount: 1 } }), "Stored when revised");
  assert.equal(revisionBaseLabel(null, { baseData: null }), "Original");
});
