import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import ts from "typescript";

const source = ts.transpileModule(await readFile(new URL("../src/lib/watchlistPage.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const {
  orderWatchlistTabs,
  parseWatchlistId,
  watchlistHoldingKind,
  validateWatchlistEdit,
  watchlistSymbols,
  liveChangePercent,
  formatSignedPercent,
  watchlistRows,
  sortWatchlistRows,
  nextWatchlistRowSort,
  watchlistKind,
} = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);

const watchlist = (id, name, flags = {}) => ({
  id,
  name,
  isPrimary: false,
  isSecondary: false,
  isPinned: false,
  trackedChangeDurationTradingDays: 1,
  ...flags,
});

test("tabs put pinned watchlists first, then primary, secondary and the others by name", () => {
  const ordered = orderWatchlistTabs([
    watchlist(1, "zeta"),
    watchlist(2, "Beta", { isPinned: true }),
    watchlist(3, "Secondary", { isSecondary: true }),
    watchlist(4, "alpha", { isPinned: true }),
    watchlist(5, "Primary", { isPrimary: true }),
    watchlist(6, "Pinned secondary", { isPinned: true, isSecondary: true }),
    watchlist(7, "Apple"),
  ]);
  assert.deepEqual(ordered.map((item) => item.id), [6, 4, 2, 5, 3, 7, 1]);
});

test("route ids must be positive integers", () => {
  assert.equal(parseWatchlistId("12"), 12);
  for (const value of [undefined, "", "0", "-1", "1.5", "abc", "99999999999999999999"]) {
    assert.equal(parseWatchlistId(value), null, String(value));
  }
});

test("only one other watchlist can hold the primary or secondary kind", () => {
  const all = [watchlist(1, "Core", { isPrimary: true }), watchlist(2, "Other")];
  assert.equal(watchlistHoldingKind(all, "primary", 2)?.name, "Core");
  assert.equal(watchlistHoldingKind(all, "primary", 1), null);
  assert.equal(watchlistHoldingKind(all, "secondary", 2), null);
  assert.equal(watchlistHoldingKind(all, "default", 2), null);
  assert.equal(watchlistKind(all[0]), "primary");
});

test("edits need a trimmed name and a whole number of trading days of at least 1", () => {
  assert.deepEqual(validateWatchlistEdit({ name: "  Tech ", trackedDaysText: " 5 " }), { ok: true, name: "Tech", trackedDays: 5 });
  const invalid = validateWatchlistEdit({ name: " ", trackedDaysText: "0" });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.nameError);
  assert.ok(invalid.trackedDaysError);
  for (const text of ["", "1.5", "-2", "abc"]) {
    assert.equal(validateWatchlistEdit({ name: "A", trackedDaysText: text }).ok, false, text);
  }
});

const full = {
  ...watchlist(1, "Tech"),
  watchedSecurities: [
    { securityId: 1, name: "Beta Corp", symbol: "beta ", previousClosePrice: 100 },
    { securityId: 2, name: "Alpha Inc", symbol: "ALP", previousClosePrice: 50 },
    { securityId: 3, name: "Gamma", symbol: "GAM", previousClosePrice: 0 },
    { securityId: 4, name: "Delta", symbol: "ALP", previousClosePrice: 20 },
  ],
};

test("symbols are normalized and unique", () => {
  assert.deepEqual(watchlistSymbols(full), ["BETA", "ALP", "GAM"]);
  assert.deepEqual(watchlistSymbols(null), []);
});

test("the live change needs a finite positive live price and reference close", () => {
  assert.equal(liveChangePercent(100, 110), 10);
  // A live price below the reference close is a fall and keeps its sign.
  const fall = liveChangePercent(49187.5, 49151.5);
  assert.ok(fall < 0);
  assert.equal(formatSignedPercent(fall), "\u22120.07%");
  assert.equal(formatSignedPercent(10), "+10.00%");
  assert.equal(formatSignedPercent(-0.001), "0.00%");
  assert.equal(formatSignedPercent(0), "0.00%");
  assert.equal(liveChangePercent(100, undefined), null);
  assert.equal(liveChangePercent(100, 0), null);
  assert.equal(liveChangePercent(0, 10), null);
  assert.equal(liveChangePercent(Number.NaN, 10), null);
});

test("rows carry live changes and sort by rise or fall with unavailable changes last", () => {
  const prices = new Map([
    ["BETA", { symbol: "BETA", price: 90 }],
    ["ALP", { symbol: "ALP", price: 55 }],
    ["GAM", { symbol: "GAM", price: 5 }],
  ]);
  const rows = watchlistRows(full, prices);
  assert.deepEqual(rows.map((row) => row.change), [-10, 10, null, 175]);
  assert.equal(rows[2].livePrice, null);

  assert.deepEqual(sortWatchlistRows(rows, "name").map((row) => row.name), ["Alpha Inc", "Beta Corp", "Delta", "Gamma"]);
  assert.deepEqual(sortWatchlistRows(rows, "riseFirst").map((row) => row.securityId), [4, 2, 1, 3]);
  assert.deepEqual(sortWatchlistRows(rows, "fallFirst").map((row) => row.securityId), [1, 2, 4, 3]);
  assert.equal(nextWatchlistRowSort("name"), "riseFirst");
  assert.equal(nextWatchlistRowSort("riseFirst"), "fallFirst");
  assert.equal(nextWatchlistRowSort("fallFirst"), "name");
});
