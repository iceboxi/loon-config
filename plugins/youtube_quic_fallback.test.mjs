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

test("兩個檔案的 [Rule] 一致，且全部只擋 UDP / QUIC", () => {
  assert.equal(rules(IOS).length, 4);
  assert.deepEqual(rules(TVOS), rules(IOS));
  for (const rule of rules(IOS)) {
    assert.match(rule, /\(PROTOCOL,(UDP|QUIC)\)/);
    assert.match(rule, /,REJECT$/);
  }
});

test("iOS 版不套用到 Apple TV，tvOS 版只套用到 Apple TV", () => {
  assert.ok(systems(IOS).length > 0, "#!system 留空等於全部系統，含 tvOS");
  assert.ok(!systems(IOS).includes("tvos"));
  assert.deepEqual(systems(TVOS), ["tvos"]);
});

test("tvOS 版不做 MitM", () => {
  assert.doesNotMatch(TVOS, /^\[MitM\]/im);
});

test("config 裝了 iOS 版，tvOS 版預設關閉", () => {
  const base = "https://raw.githubusercontent.com/iceboxi/loon-config/main/plugins/";
  const config = readFileSync(new URL("../config/Loon_NoProxy_Adblock.conf", import.meta.url), "utf8");
  assert.ok(config.includes(`${base}YouTube_QUIC_Fallback.lpx, enabled=true`));
  assert.ok(config.includes(`${base}YouTube_QUIC_Fallback_tvOS.lpx, enabled=false`));
});
