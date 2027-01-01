import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const sourcePath = fileURLToPath(
  new URL("../src/lib/displaySettingsRegistry.ts", import.meta.url),
);
const source = await readFile(sourcePath, "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ES2022,
    target: ts.ScriptTarget.ES2022,
  },
});
const registry = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);

test("registered display values follow their schemas for both device profiles", () => {
  assert.equal(registry.isDisplaySettingAllowedForProfile("chart.security.logScale", "desktop"), true);
  assert.equal(registry.isDisplaySettingAllowedForProfile("chart.security.logScale", "mobile"), true);
  assert.equal(registry.decodeDisplaySetting("chart.security.logScale", "true"), true);
  assert.equal(registry.isValidDisplaySettingValue("chart.security.cardDistance", 20), true);
  assert.equal(registry.isValidDisplaySettingValue("chart.security.cardDistance", 19), false);
  assert.equal(registry.isValidDisplaySettingValue("chart.security.hover.behavior", "dynamic"), true);
  assert.equal(registry.isValidDisplaySettingValue("chart.security.hover.behavior", "sometimes"), false);
});

test("unregistered keys and invalid stored values are rejected", () => {
  assert.equal(registry.isDisplaySettingAllowedForProfile("security/123/logScale", "desktop"), false);
  assert.equal(registry.decodeDisplaySetting("chart.security.logScale", "1"), null);
  assert.equal(registry.decodeDisplaySetting("chart.security.cardDistance", "49"), null);
  assert.throws(() =>
    registry.encodeDisplaySetting("chart.security.logScale", "true"),
  );
});

test("market state history days default to two and require a positive safe integer", () => {
  const key = "chart.marketState.days";
  assert.equal(registry.defaultDisplaySetting(key), 2);
  assert.equal(registry.isDisplaySettingAllowedForProfile(key, "desktop"), true);
  assert.equal(registry.isDisplaySettingAllowedForProfile(key, "mobile"), true);
  assert.equal(registry.decodeDisplaySetting(key, "1"), 1);
  assert.equal(registry.decodeDisplaySetting(key, "30"), 30);
  assert.equal(registry.decodeDisplaySetting(key, "0"), null);
  assert.equal(registry.decodeDisplaySetting(key, "1.5"), null);
  assert.equal(registry.decodeDisplaySetting(key, "9007199254740992"), null);
});

test("distribution chart settings have persistent, validated defaults", () => {
  const settings = [
    ["chart.growthDistribution.windowMonths", 24, 0, 601],
    ["chart.growthDistribution.bandwidthTenths", 30, 0, 1001],
    ["chart.drawdownDistribution.windowMonths", 24, 0, 601],
    ["chart.drawdownDistribution.bandwidthTenths", 1, 0, 1001],
  ];
  for (const [key, defaultValue, below, above] of settings) {
    assert.equal(registry.defaultDisplaySetting(key), defaultValue);
    assert.equal(registry.isDisplaySettingAllowedForProfile(key, "desktop"), true);
    assert.equal(registry.isDisplaySettingAllowedForProfile(key, "mobile"), true);
    assert.equal(registry.isValidDisplaySettingValue(key, below), false);
    assert.equal(registry.isValidDisplaySettingValue(key, above), false);
    assert.equal(registry.isValidDisplaySettingValue(key, 1.5), false);
  }
  assert.equal(registry.defaultDisplaySetting("chart.growthDistribution.showBuckets"), true);
  assert.equal(registry.defaultDisplaySetting("chart.growthDistribution.syncZoom"), false);
});

test("json settings accept bounded object documents only", () => {
  const layout = '{"version":1,"watchlists":{"1":[0,0]}}';
  assert.equal(registry.decodeDisplaySetting("dashboard.layout", layout), layout);
  assert.equal(registry.defaultDisplaySetting("dashboard.layout"), '{"version":1,"watchlists":{}}');
  assert.equal(registry.decodeDisplaySetting("dashboard.layout", "[1]"), null);
  assert.equal(registry.decodeDisplaySetting("dashboard.layout", "{"), null);
  assert.equal(registry.isValidDisplaySettingValue("dashboard.layout", `{"x":"${"a".repeat(4000)}"}`), false);
});
