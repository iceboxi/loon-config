import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runLoonScript } from "./loon-mock.mjs";

const source = readFileSync(new URL("./example_checkin.js", import.meta.url), "utf8");
const run = (options) => runLoonScript(source, options);

test("擷取：把請求的 Cookie 存起來並通知", () => {
  const result = run({ request: { url: "https://example.com/api/user/profile", headers: { cookie: "sid=abc" } } });
  assert.equal(result.store.example_checkin_cookie, "sid=abc");
  assert.equal(result.notifications.length, 1);
  assert.deepEqual(result.doneWith, {});
  assert.equal(result.httpCalls.length, 0);
});

test("擷取：Cookie 沒變就不重複通知", () => {
  const result = run({
    request: { url: "https://example.com/api/user/profile", headers: { Cookie: "sid=abc" } },
    store: { example_checkin_cookie: "sid=abc" },
  });
  assert.equal(result.notifications.length, 0);
  assert.equal(result.doneCount, 1);
});

test("簽到：沒有 Cookie 時不發請求，通知去擷取", () => {
  const result = run();
  assert.equal(result.httpCalls.length, 0);
  assert.match(result.notifications[0].content, /尚未擷取 Cookie/);
  assert.equal(result.doneCount, 1);
});

test("簽到：帶 Cookie、關閉 insecure，成功時通知成功", () => {
  const result = run({
    store: { example_checkin_cookie: "sid=abc" },
    httpReply: { status: 200, body: JSON.stringify({ success: true, message: "+10 點" }) },
  });
  assert.equal(result.httpCalls.length, 1);
  const call = result.httpCalls[0];
  assert.equal(call.method, "post");
  assert.equal(call.url, "https://example.com/api/checkin");
  assert.equal(call.headers.Cookie, "sid=abc");
  assert.equal(call.insecure, false);
  assert.deepEqual(result.notifications[0], { title: "範例站", subtitle: "簽到成功", content: "+10 點" });
  assert.equal(result.doneCount, 1);
});

test("簽到：401 時提示 Cookie 失效", () => {
  const result = run({ store: { example_checkin_cookie: "sid=old" }, httpReply: { status: 401, body: "" } });
  assert.equal(result.notifications[0].subtitle, "簽到失敗");
  assert.match(result.notifications[0].content, /Cookie 失效/);
});

test("簽到：網路錯誤時通知錯誤內容", () => {
  const result = run({ store: { example_checkin_cookie: "sid=abc" }, httpReply: { error: "timeout" } });
  assert.deepEqual(result.notifications[0], { title: "範例站", subtitle: "簽到失敗", content: "timeout" });
  assert.equal(result.doneCount, 1);
});
