import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name) => readFileSync(new URL(`./${name}`, import.meta.url), "utf8");
const IOS = read("YouTube_QUIC_Fallback.lpx");
const TVOS = read("YouTube_QUIC_Fallback_tvOS.lpx");

const rules = (plugin) => {
  const section = plugin.split(/^\[Rule\]$/m)[1]?.split(/^\[/m)[0] ?? "";
  return section.split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#"));
};
const systems = (plugin) =>
  (plugin.match(/^#!system\s*=\s*(.*)$/m)?.[1] ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);

test("只擋 UDP / QUIC", () => {
  assert.equal(rules(TVOS).length, 4);
  for (const rule of rules(TVOS)) {
    assert.match(rule, /\(PROTOCOL,(UDP|QUIC)\)/);
    assert.match(rule, /,REJECT$/);
  }
});

test("iOS 版和 tvOS 版的規則一致，iOS 版不套用到 Apple TV", () => {
  assert.deepEqual(rules(IOS), rules(TVOS));
  assert.ok(systems(IOS).length > 0, "#!system 留空等於全部系統，含 tvOS");
  assert.ok(!systems(IOS).includes("tvos"));
});

test("tvOS 版只套用到 Apple TV，且不做 MitM", () => {
  assert.deepEqual(systems(TVOS), ["tvos"]);
  assert.doesNotMatch(TVOS, /^\[MitM\]/im);
});

test("config 裡預設關閉", () => {
  const config = readFileSync(new URL("../config/Loon_NoProxy_Adblock.conf", import.meta.url), "utf8");
  assert.ok(config.includes("/plugins/YouTube_QUIC_Fallback_tvOS.lpx, enabled=false"));
});
