import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const PLUGIN = readFileSync(new URL("./YouTube_Music.lpx", import.meta.url), "utf8");
const CONFIG = readFileSync(new URL("../config/Loon_NoProxy_Adblock.conf", import.meta.url), "utf8");

const scripts = PLUGIN.split("\n").filter((line) => /^(request|response) if /.test(line));

test("每條腳本都只對 YouTube Music 的 User-Agent 生效", () => {
  assert.equal(scripts.length, 3);
  for (const line of scripts) assert.match(line, /&& \$\{request\.header\['User-Agent'\]\} ~= \/youtubemusic\/i then /);
});

test("不套用到 Apple TV", () => {
  const systems = PLUGIN.match(/^#!system\s*=\s*(.*)$/m)?.[1] ?? "";
  assert.ok(systems.trim(), "#!system 留空等於全部系統，含 tvOS");
  assert.doesNotMatch(systems, /tvos/i);
});

test("config 裡 YouTube_Music 排在 devchristian 前面（實測可用的順序）", () => {
  const music = CONFIG.indexOf("/plugins/YouTube_Music.lpx, enabled=");
  const devchristian = CONFIG.indexOf("devchristian1337/loon-plugins/main/Plugins/YouTube.lpx, enabled=");
  assert.ok(music >= 0 && devchristian >= 0);
  assert.ok(music < devchristian);
});
