import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const compile = async (path) =>
  ts.transpileModule(await readFile(new URL(path, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
const dataModule = (source) => `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;

const detail = dataModule(await compile("../src/lib/dataCorrectionDetail.ts"));
const { priceSelectionReportTargets, payoutSelectionReportTargets, reportTargetLabel, buildNewCorrectionRequest, alreadyStoredMessage, isReportablePriceDate, revisionDateError, afterLastStoredDayMessage, lastStoredPriceDate } = await import(
  dataModule((await compile("../src/lib/dataCorrectionReport.ts")).replace('"./dataCorrectionDetail"', JSON.stringify(detail)))
);

const price = { date: "2024-06-07T00:00:00", open: 10, high: 12, low: 9, close: 11, average: 10.5 };
const otherPrice = { ...price, date: "2024-06-10T00:00:00" };

test("a selected date offers its stored daily price, a missing daily price, and its split or a missing split", () => {
  const withSplit = priceSelectionReportTargets("2024-06-07", [price, otherPrice], [{ id: 3, date: "2024-06-07T00:00:00", splitRatio: 4 }]);
  assert.deepEqual(withSplit, [
    { kind: "dailyPrice", date: "2024-06-07", original: { date: "2024-06-07", open: 10, high: 12, low: 9, close: 11, average: 10.5 }, lastStoredDate: "2024-06-10" },
    { kind: "dailyPrice", date: "2024-06-07", original: null, storedDates: ["2024-06-07", "2024-06-10"], lastStoredDate: "2024-06-10" },
    { kind: "split", date: "2024-06-07", original: { date: "2024-06-07", splitRatio: 4 }, lastStoredDate: "2024-06-10" },
  ]);
  assert.deepEqual(withSplit.map(reportTargetLabel), ["Daily price", "Missing daily price", "Split"]);

  const withoutSplit = priceSelectionReportTargets("2024-06-07", [price], [{ date: "2020-01-02", splitRatio: 2 }]);
  assert.deepEqual(withoutSplit[2], { kind: "split", date: "2024-06-07", original: null, storedDates: ["2020-01-02"], lastStoredDate: "2024-06-07" });
  assert.equal(reportTargetLabel(withoutSplit[2]), "Missing split");
});

test("a live price that is not stored yet offers nothing; securities without splits offer no split", () => {
  assert.deepEqual(priceSelectionReportTargets("2024-06-08", [price], []), []);
  assert.equal(isReportablePriceDate("2024-06-08", [price]), false);
  assert.equal(isReportablePriceDate("2024-06-07", [price]), true);
  assert.deepEqual(
    priceSelectionReportTargets("2024-06-07", [price], null).map((target) => [target.kind, target.original === null]),
    [["dailyPrice", false], ["dailyPrice", true]],
  );
});

test("a revision adding a data point at a stored date gets the server's message on the date field", () => {
  const proposal = { kind: "dividendPayout", operation: "add", proposedData: { payoutDate: "2024-03-01", payoutAmount: 0.3 } };
  assert.deepEqual(revisionDateError(proposal, ["2024-03-01T00:00:00"], null), {
    payoutDate: alreadyStoredMessage("dividendPayout", "2024-03-01"),
  });
  assert.equal(revisionDateError(proposal, ["2024-03-02"], null), null);
  assert.equal(revisionDateError(proposal, null, null), null, "without stored dates, only the server checks");
  assert.equal(revisionDateError({ ...proposal, operation: "update" }, ["2024-03-01"], null), null);
});

test("a revision may not propose a date after the security's last stored day, whatever its operation", () => {
  const moved = { kind: "split", operation: "update", proposedData: { date: "2024-06-11", splitRatio: 2 } };
  assert.deepEqual(revisionDateError(moved, null, "2024-06-10"), { date: afterLastStoredDayMessage("2024-06-11", "2024-06-10") });
  assert.equal(
    afterLastStoredDayMessage("2024-06-11", "2024-06-10"),
    "2024-06-11 is after the security's last stored day (2024-06-10). Corrections cannot affect days that the automatic updates have not stored yet.",
  );
  assert.equal(revisionDateError({ ...moved, proposedData: { date: "2024-06-10", splitRatio: 2 } }, null, "2024-06-10"), null);
  assert.equal(revisionDateError({ kind: "split", operation: "delete", proposedData: null }, null, "2024-06-10"), null);
  assert.equal(lastStoredPriceDate([otherPrice, price]), "2024-06-10");
  assert.equal(lastStoredPriceDate([]), null);
});

test("reports reject the reported and the proposed date after the last stored day, with the server's message", () => {
  const laterPayout = payoutSelectionReportTargets({ payoutDate: "2024-07-01", payoutAmount: 1 }, [], "2024-06-10")[0];
  const deletion = build({ target: laterPayout, operation: "delete", draft: {} });
  assert.deepEqual(deletion.formErrors, [afterLastStoredDayMessage("2024-07-01", "2024-06-10")]);
  const update = build({ target: laterPayout, operation: "update", draft: { payoutDate: "2024-07-01", payoutAmount: "2" } });
  assert.deepEqual(update.errors, [afterLastStoredDayMessage("2024-07-01", "2024-06-10")], "the same date is reported once");

  const [, , missingSplit] = priceSelectionReportTargets("2024-06-07", [price, otherPrice], []);
  const lateSplit = build({ target: missingSplit, operation: "add", draft: { date: "2024-06-12", splitRatio: "2:1" } });
  assert.deepEqual(lateSplit.fieldErrors, { date: afterLastStoredDayMessage("2024-06-12", "2024-06-10") });
  assert.equal(build({ target: missingSplit, operation: "add", draft: { date: "2024-06-10", splitRatio: "2:1" } }).ok, true);
});

test("a selected payout offers the payout and a missing payout, identified by date without an id", () => {
  const targets = payoutSelectionReportTargets(
    { id: 9, payoutDate: "2024-03-01T00:00:00", payoutAmount: 0.24 },
    [{ payoutDate: "2023-03-01T00:00:00" }, { payoutDate: "2024-03-01T00:00:00" }],
    "2024-06-10",
  );
  assert.deepEqual(targets, [
    { kind: "dividendPayout", date: "2024-03-01", original: { payoutDate: "2024-03-01", payoutAmount: 0.24 }, lastStoredDate: "2024-06-10" },
    { kind: "dividendPayout", date: "2024-03-01", original: null, storedDates: ["2023-03-01", "2024-03-01"], lastStoredDate: "2024-06-10" },
  ]);
  assert.deepEqual(targets.map(reportTargetLabel), ["Dividend payout", "Missing dividend payout"]);
});

const build = (overrides) =>
  buildNewCorrectionRequest({
    securityId: 5,
    explanation: "  The exchange reported something else.  ",
    maxMessageLength: 1000,
    today: "2024-12-31",
    ...overrides,
  });

test("adding a missing split uses the edited split date as the data point date", () => {
  const built = build({
    target: { kind: "split", date: "2024-06-07", original: null },
    operation: "add",
    draft: { date: "2024-06-10", splitRatio: "10" },
  });
  assert.deepEqual(built, {
    ok: true,
    request: {
      kind: "split",
      securityId: 5,
      dataPointDate: "2024-06-10",
      operation: "add",
      explanation: "The exchange reported something else.",
      proposedData: { date: "2024-06-10", splitRatio: 10 },
    },
  });
});

test("updates and deletions are identified by the stored data point's date, even if the proposal moves it", () => {
  const target = { kind: "split", date: "2024-06-07", original: { date: "2024-06-07", splitRatio: 4 } };
  const update = build({ target, operation: "update", draft: { date: "2024-06-10", splitRatio: "4" } });
  assert.equal(update.ok, true);
  assert.equal(update.request.dataPointDate, "2024-06-07");

  const deletion = build({ target: payoutSelectionReportTargets({ payoutDate: "2024-03-01", payoutAmount: 1 }, [], null)[0], operation: "delete", draft: {} });
  assert.deepEqual(deletion.request, {
    kind: "dividendPayout", securityId: 5, dataPointDate: "2024-03-01", operation: "delete",
    explanation: "The exchange reported something else.", proposedData: null,
  });
});

test("an explanation is required and limited after trimming, and value errors are reported together", () => {
  const target = { kind: "split", date: "2024-06-07", original: { date: "2024-06-07", splitRatio: 4 } };
  assert.deepEqual(build({ target, operation: "delete", draft: {}, explanation: "   " }).errors, ["Explain what is wrong with the data."]);
  assert.deepEqual(build({ target, operation: "delete", draft: {}, explanation: ` ${"x".repeat(12)} `, maxMessageLength: 10 }).errors, [
    "The explanation is 2 characters too long.",
  ]);
  const both = build({ target, operation: "update", draft: { date: "2024-06-07", splitRatio: "4" }, explanation: "" });
  assert.deepEqual(both.errors, ["The proposal is identical to the original data.", "Explain what is wrong with the data."]);
  assert.deepEqual(both.formErrors, both.errors);
});

test("adding a missing daily price or payout works for a free date and points to an update for a stored one", () => {
  const [, missingPrice] = priceSelectionReportTargets("2024-06-07", [price, otherPrice], null);
  const priceDraft = { date: "2024-06-08", open: "10", high: "12,5", low: "9", close: "11", average: "10.75" };
  const added = build({ target: missingPrice, operation: "add", draft: priceDraft });
  assert.equal(added.ok, true);
  assert.equal(added.request.dataPointDate, "2024-06-08");
  assert.deepEqual(added.request.proposedData, { date: "2024-06-08", open: 10, high: 12.5, low: 9, close: 11, average: 10.75 });

  const taken = build({ target: missingPrice, operation: "add", draft: { ...priceDraft, date: "2024-06-10" } });
  assert.equal(taken.ok, false);
  assert.deepEqual(taken.fieldErrors, { date: alreadyStoredMessage("dailyPrice", "2024-06-10") });
  assert.equal(alreadyStoredMessage("dailyPrice", "2024-06-10"), "A daily price is already stored for 2024-06-10. Report it as a correction (update) instead.");

  const [, missingPayout] = payoutSelectionReportTargets({ payoutDate: "2024-03-01", payoutAmount: 1 }, [{ payoutDate: "2024-03-01" }], null);
  const payoutTaken = build({ target: missingPayout, operation: "add", draft: { payoutDate: "2024-03-01", payoutAmount: "1.1" } });
  assert.deepEqual(payoutTaken.fieldErrors, { payoutDate: alreadyStoredMessage("dividendPayout", "2024-03-01") });
  const payoutAdded = build({ target: missingPayout, operation: "add", draft: { payoutDate: "2024-09-02", payoutAmount: "1.1" } });
  assert.deepEqual(payoutAdded.request.proposedData, { payoutDate: "2024-09-02", payoutAmount: 1.1 });
  assert.equal(payoutAdded.request.dataPointDate, "2024-09-02");
});