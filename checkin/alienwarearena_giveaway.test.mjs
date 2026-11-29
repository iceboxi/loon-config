import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runLoonScript } from "./loon-mock.mjs";

const source = readFileSync(new URL("./alienwarearena_giveaway.js", import.meta.url), "utf8");
const run = (options) => runLoonScript(source, options);

// Location 的寫法取自 2026-11-30 實際對 /ucf/Giveaway 的 302 回應
const redirectTo = (id, slug) => ({ status: 302, headers: { Location: `/ucf/show/${id}/Giveaway/${slug}` } });
const CURRENT = redirectTo("2176689", "the-legend-of-california-closed-alpha-key-giveaway");

test("請求：GET /ucf/Giveaway、不跟隨轉址、不帶 Cookie", () => {
  const result = run({ httpReply: CURRENT });
  const call = result.httpCalls[0];
  assert.equal(call.method, "get");
  assert.equal(call.url, "https://www.alienwarearena.com/ucf/Giveaway");
  assert.equal(call["auto-redirect"], false);
  assert.equal(call.headers, undefined);
  assert.equal(result.doneCount, 1);
});

test("第一次執行：記下 ID 並通知開始追蹤", () => {
  const result = run({ httpReply: CURRENT });
  assert.equal(result.store.alienwarearena_last_giveaway_id, "2176689");
  assert.deepEqual(result.notifications[0], {
    title: "Alienware Arena Giveaway",
    subtitle: "開始追蹤最新 Giveaway",
    content: "the legend of california closed alpha key giveaway",
    attach: { openUrl: "https://www.alienwarearena.com/ucf/show/2176689/Giveaway/the-legend-of-california-closed-alpha-key-giveaway" },
  });
});

test("ID 跟上次相同：不通知", () => {
  const result = run({ store: { alienwarearena_last_giveaway_id: "2176689" }, httpReply: CURRENT });
  assert.equal(result.notifications.length, 0);
  assert.equal(result.doneCount, 1);
});

test("ID 不同：更新記錄並通知新的 Giveaway", () => {
  const result = run({ store: { alienwarearena_last_giveaway_id: "2176689" }, httpReply: redirectTo("2177001", "some-game-steam-key-giveaway") });
  assert.equal(result.store.alienwarearena_last_giveaway_id, "2177001");
  assert.equal(result.notifications[0].subtitle, "有新的 Giveaway");
  assert.equal(result.notifications[0].content, "some game steam key giveaway");
  assert.equal(result.notifications[0].attach.openUrl, "https://www.alienwarearena.com/ucf/show/2177001/Giveaway/some-game-steam-key-giveaway");
});

test("延遲：隨機等 0–5 分鐘才發請求", () => {
  const result = run({ random: () => 0.5, httpReply: CURRENT });
  assert.deepEqual(result.timerDelays, [2.5 * 60 * 1000]);
  assert.equal(result.httpCalls.length, 1);
});

test("延遲：不會超過 5 分鐘", () => {
  const result = run({ random: () => 0.999999, httpReply: CURRENT });
  assert.ok(result.timerDelays[0] < 5 * 60 * 1000);
});

test("網路錯誤：不通知、不改記錄", () => {
  const result = run({ store: { alienwarearena_last_giveaway_id: "2176689" }, httpReply: { error: "timeout" } });
  assert.equal(result.notifications.length, 0);
  assert.equal(result.store.alienwarearena_last_giveaway_id, "2176689");
  assert.equal(result.doneCount, 1);
});

test("沒有轉址到 giveaway 頁面：不通知、不改記錄", () => {
  const result = run({ store: { alienwarearena_last_giveaway_id: "2176689" }, httpReply: { status: 200, headers: {} } });
  assert.equal(result.notifications.length, 0);
  assert.equal(result.store.alienwarearena_last_giveaway_id, "2176689");
});
