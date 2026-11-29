import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runLoonScript } from "./loon-mock.mjs";

const source = readFileSync(new URL("./alienwarearena.js", import.meta.url), "utf8");
const run = (options) => runLoonScript(source, options);

const PAGE_URL = "https://www.alienwarearena.com/control-center";
const API_URL = "https://www.alienwarearena.com/api/v1/users/arp/status";
const SAFARI_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X) Safari/604.1";
const SESSION = { alienwarearena_cookie: "PHPSESSID=abc; REMEMBERME=xyz", alienwarearena_user_agent: SAFARI_UA };
const LOGGED_IN_PAGE = '<script>var user_is_logged_in = true\nvar user_username = "ice";</script>';
// 未登入頁面的寫法取自 2026-11-30 實際抓到的 control-center → /login 頁面
const LOGGED_OUT_PAGE = "<script>var user_is_logged_in = false\nvar user_username = null;</script>";
// 結構取自 2026-11-30 實際的 /api/v1/users/arp/status 回應（已刪減）
const ARP_STATUS = JSON.stringify({ daily_arp: [], calendar: { current_day: { count: 25, extra_arp: 10 }, calendar: {} } });
const replies = (page, api) => (call) => (call.url === PAGE_URL ? page : api);

test("擷取：存下 Cookie 與 User-Agent 並通知", () => {
  const result = run({
    request: { url: PAGE_URL, headers: { Cookie: "PHPSESSID=abc", "User-Agent": SAFARI_UA } },
    response: { status: 200, headers: {} },
  });
  assert.equal(result.store.alienwarearena_cookie, "PHPSESSID=abc");
  assert.equal(result.store.alienwarearena_user_agent, SAFARI_UA);
  assert.equal(result.notifications[0].subtitle, "已更新 Cookie");
  assert.deepEqual(result.doneWith, {});
  assert.equal(result.httpCalls.length, 0);
});

test("擷取：請求沒帶 Cookie 時什麼都不存", () => {
  const result = run({ request: { url: PAGE_URL, headers: {} }, response: { status: 200, headers: {} } });
  assert.deepEqual(Object.keys(result.store), []);
  assert.equal(result.notifications.length, 0);
  assert.equal(result.doneCount, 1);
});

test("造訪：沒有 Cookie 時不發請求", () => {
  const result = run();
  assert.equal(result.httpCalls.length, 0);
  assert.match(result.notifications[0].content, /尚未擷取 Cookie/);
});

test("造訪：先 GET control-center 再 GET ARP API，兩次都帶 Cookie 與 UA、不自動轉址、關閉 insecure", () => {
  const result = run({ store: SESSION, httpReply: replies({ body: LOGGED_IN_PAGE }, { body: ARP_STATUS }) });
  assert.deepEqual(result.httpCalls.map((c) => c.url), [PAGE_URL, API_URL]);
  for (const call of result.httpCalls) {
    assert.equal(call.method, "get");
    assert.equal(call.headers.Cookie, "PHPSESSID=abc; REMEMBERME=xyz");
    assert.equal(call.headers["User-Agent"], SAFARI_UA);
    assert.equal(call["auto-redirect"], false);
    assert.equal(call.insecure, false);
  }
  assert.equal(result.doneCount, 1);
});

test("造訪：成功時通知本月天數", () => {
  const result = run({ store: SESSION, httpReply: replies({ body: LOGGED_IN_PAGE }, { body: ARP_STATUS }) });
  assert.deepEqual(result.notifications[0], { title: "Alienware Arena", subtitle: "今日造訪完成", content: "本月第 25 天" });
});

test("造訪：API 失敗時仍算造訪完成，並說明讀不到天數", () => {
  const result = run({ store: SESSION, httpReply: replies({ body: LOGGED_IN_PAGE }, { status: 401, body: '{"code":401}' }) });
  assert.deepEqual(result.notifications[0], { title: "Alienware Arena", subtitle: "今日造訪完成", content: "無法讀取本月天數" });
});

test("造訪：302 到 /login 時提示 Cookie 失效，且不呼叫 API", () => {
  const result = run({
    store: SESSION,
    httpReply: { status: 302, headers: { Location: "https://www.alienwarearena.com/login?return=https%3A%2F%2Fwww.alienwarearena.com%2Fcontrol-center" } },
  });
  assert.equal(result.httpCalls.length, 1);
  assert.equal(result.notifications[0].subtitle, "造訪失敗");
  assert.match(result.notifications[0].content, /Cookie 失效/);
});

test("造訪：200 但頁面是未登入狀態時判定失敗", () => {
  const result = run({ store: SESSION, httpReply: { status: 200, body: LOGGED_OUT_PAGE } });
  assert.equal(result.httpCalls.length, 1);
  assert.match(result.notifications[0].content, /未登入/);
});

test("造訪：依 max_delay_minutes 隨機延遲後才發請求", () => {
  const result = run({
    store: SESSION,
    argument: { max_delay_minutes: 15 },
    random: () => 0.5,
    httpReply: replies({ body: LOGGED_IN_PAGE }, { body: ARP_STATUS }),
  });
  assert.deepEqual(result.timerDelays, [7.5 * 60 * 1000]);
  assert.equal(result.httpCalls.length, 2);
});

test("造訪：延遲不會超過上限", () => {
  const result = run({ store: SESSION, argument: { max_delay_minutes: 15 }, random: () => 0.999999, httpReply: { error: "x" } });
  assert.ok(result.timerDelays[0] < 15 * 60 * 1000);
});

test("造訪：沒有參數或上限為 0 時不延遲", () => {
  assert.deepEqual(run({ store: SESSION, httpReply: { error: "x" } }).timerDelays, [0]);
  assert.deepEqual(run({ store: SESSION, argument: { max_delay_minutes: 0 }, random: () => 0.5, httpReply: { error: "x" } }).timerDelays, [0]);
});

test("擷取：不經過延遲", () => {
  const result = run({ request: { url: PAGE_URL, headers: { Cookie: "a=1" } }, response: { status: 200, headers: {} }, argument: { max_delay_minutes: 30 } });
  assert.deepEqual(result.timerDelays, []);
});

test("造訪：網路錯誤時回報錯誤", () => {
  const result = run({ store: SESSION, httpReply: { error: "timeout" } });
  assert.deepEqual(result.notifications[0], { title: "Alienware Arena", subtitle: "造訪失敗", content: "timeout" });
  assert.equal(result.doneCount, 1);
});
