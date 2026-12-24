import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/dataCorrectionList.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const {
  groupCorrectionRequests,
  groupOfStatus,
  correctionActionTitle,
  canToggleUpvote,
  upvoteUnavailableReason,
  withToggledUpvote,
  participantName,
  formatRelativeTime,
  describeNotifications,
  listStampOfRequests,
  hasNewListActivity,
} = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

const other = { displayName: "Alex", isDeleted: false, isCurrentUser: false };
const me = { displayName: "Sam", isDeleted: false, isCurrentUser: true };

function request(id, overrides = {}) {
  return {
    id,
    kind: "split",
    dataPointDate: "2025-01-07",
    operation: "update",
    status: "pending",
    securityId: 1,
    securityName: "Test",
    securitySymbol: "TST",
    requester: other,
    openedAt: "2026-01-01T00:00:00Z",
    lastActivityAt: "2026-01-01T00:00:00Z",
    closedAt: null,
    upvoteCount: 0,
    hasUpvoted: false,
    messageCount: 1,
    hasUpdates: false,
    ...overrides,
  };
}

test("approved with changes belongs to the approved group", () => {
  assert.equal(groupOfStatus("approvedWithChanges"), "approved");
  assert.equal(groupOfStatus("withdrawn"), "withdrawn");

  const groups = groupCorrectionRequests([
    request(1),
    request(2, { status: "approved", closedAt: "2026-01-02T00:00:00Z" }),
    request(3, { status: "approvedWithChanges", closedAt: "2026-01-03T00:00:00Z" }),
    request(4, { status: "rejected", closedAt: "2026-01-02T00:00:00Z" }),
    request(5, { status: "withdrawn", closedAt: "2026-01-02T00:00:00Z" }),
  ]);
  assert.deepEqual(
    Object.fromEntries(Object.entries(groups).map(([group, items]) => [group, items.map((item) => item.id)])),
    { pending: [1], approved: [3, 2], rejected: [4], withdrawn: [5] },
  );
});

test("updated requests come first, then pending by last activity and closed by closing time", () => {
  const groups = groupCorrectionRequests(
    [
      request(1, { lastActivityAt: "2026-03-01T00:00:00Z" }),
      request(2, { lastActivityAt: "2026-02-01T00:00:00Z" }),
      request(3, { lastActivityAt: "2026-01-01T00:00:00Z", hasUpdates: true }),
      request(4, { lastActivityAt: "2026-01-15T00:00:00Z" }),
      request(5, { status: "rejected", closedAt: "2026-01-01T00:00:00Z", lastActivityAt: "2026-05-01T00:00:00Z" }),
      request(6, { status: "rejected", closedAt: "2026-02-01T00:00:00Z", lastActivityAt: "2026-02-01T00:00:00Z" }),
    ],
    [4],
  );
  assert.deepEqual(groups.pending.map((item) => item.id), [4, 3, 1, 2]);
  assert.equal(groups.pending[0].hasUpdates, true, "the polled update summary marks request 4");
  assert.deepEqual(groups.rejected.map((item) => item.id), [6, 5]);
});

test("unseen pending requests are new for a reviewer and come first; closed ones are not marked", () => {
  const groups = groupCorrectionRequests(
    [
      request(1, { lastActivityAt: "2026-03-01T00:00:00Z" }),
      request(2, { lastActivityAt: "2026-01-01T00:00:00Z" }),
      request(3, { status: "rejected", closedAt: "2026-02-01T00:00:00Z" }),
    ],
    [],
    [2, 3],
  );
  assert.deepEqual(groups.pending.map((item) => [item.id, item.isNewForReviewer, item.hasUpdates]), [
    [2, true, false],
    [1, false, false],
  ]);
  assert.equal(groups.rejected[0].isNewForReviewer, false, "a stale summary must not mark a closed request");
});

test("notification text names own updates and new requests to review", () => {
  assert.equal(describeNotifications(0, 0), "No new updates");
  assert.equal(describeNotifications(1, 0), "1 of your requests has updates");
  assert.equal(describeNotifications(2, 1), "2 of your requests have updates · 1 new request to review");
  assert.equal(describeNotifications(0, 3), "3 new requests to review");
});

test("the list stamp of loaded requests detects new requests and newer activity only", () => {
  const loaded = listStampOfRequests([
    request(1, { lastActivityAt: "2026-03-01T10:00:00Z" }),
    request(2, { lastActivityAt: "2026-03-02T08:30:00.5Z" }),
  ]);
  assert.deepEqual(loaded, { requestCount: 2, lastActivityAt: "2026-03-02T08:30:00.5Z" });
  assert.deepEqual(listStampOfRequests([]), { requestCount: 0, lastActivityAt: null });

  // The same instant in another notation is not new activity.
  assert.equal(hasNewListActivity(loaded, { requestCount: 2, lastActivityAt: "2026-03-02T08:30:00.500Z" }), false);
  assert.equal(hasNewListActivity(loaded, { requestCount: 2, lastActivityAt: "2026-03-02T08:30:01Z" }), true);
  assert.equal(hasNewListActivity(loaded, { requestCount: 3, lastActivityAt: "2026-03-02T08:30:00.5Z" }), true);
  assert.equal(hasNewListActivity(listStampOfRequests([]), { requestCount: 0, lastActivityAt: null }), false);
});

test("titles describe what the request suggests", () => {
  assert.equal(correctionActionTitle("split", "add"), "Add missing split");
  assert.equal(correctionActionTitle("dailyPrice", "update"), "Correct daily price");
  assert.equal(correctionActionTitle("dividendPayout", "delete"), "Remove dividend payout");
});

test("only pending requests of other users can be upvoted", () => {
  assert.equal(canToggleUpvote(request(1)), true);
  assert.equal(canToggleUpvote(request(1, { requester: me })), false);
  assert.equal(canToggleUpvote(request(1, { status: "approved" })), false);
  assert.equal(upvoteUnavailableReason(true, "pending"), "You cannot upvote your own request");
  assert.equal(upvoteUnavailableReason(false, "withdrawn"), "Closed requests cannot be upvoted");
  assert.equal(upvoteUnavailableReason(false, "pending"), null);
});

test("toggling an upvote adjusts the count and never goes below zero", () => {
  assert.deepEqual(
    [withToggledUpvote(request(1, { upvoteCount: 2 })).upvoteCount, withToggledUpvote(request(1, { upvoteCount: 2 })).hasUpvoted],
    [3, true],
  );
  const removed = withToggledUpvote(request(1, { upvoteCount: 0, hasUpvoted: true }));
  assert.equal(removed.upvoteCount, 0);
  assert.equal(removed.hasUpvoted, false);
});

test("participant names mark deleted users and the current user", () => {
  assert.equal(participantName(other), "Alex");
  assert.equal(participantName(me), "Sam (you)");
  assert.equal(participantName({ displayName: null, isDeleted: true, isCurrentUser: false }), "Deleted user");
  assert.equal(participantName(null), "Deleted user");
});

test("relative times use the largest whole unit", () => {
  const now = Date.parse("2026-12-24T12:00:00Z");
  assert.equal(formatRelativeTime("2026-12-24T11:59:30Z", now, "en"), "just now");
  assert.equal(formatRelativeTime("2026-12-24T12:00:30Z", now, "en"), "just now");
  assert.equal(formatRelativeTime("2026-12-24T11:55:00Z", now, "en"), "5 minutes ago");
  assert.equal(formatRelativeTime("2026-12-24T09:00:00Z", now, "en"), "3 hours ago");
  assert.equal(formatRelativeTime("2026-12-23T12:00:00Z", now, "en"), "yesterday");
  assert.equal(formatRelativeTime("2026-12-10T12:00:00Z", now, "en"), "2 weeks ago");
  assert.equal(formatRelativeTime("not a date", now, "en"), "not a date");
});
