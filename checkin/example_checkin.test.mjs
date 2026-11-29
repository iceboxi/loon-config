// 用模擬的 Loon 全域物件執行簽到腳本；新站台照抄這份並改 SCRIPT 路徑與斷言。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SCRIPT = new URL("./example_checkin.js", import.meta.url);
const source = readFileSync(SCRIPT, "utf8");

function runLoonScript({ request, store = {}, httpReply } = {}) {
  const run = { store: { ...store }, notifications: [], httpCalls: [], doneWith: undefined, doneCount: 0 };
  const context = {
    $persistentStore: {
      read: (key) => run.store[key] ?? null,
      write: (value, key) => ((run.store[key] = value), true),
    },
    $notification: { post: (title, subtitle, content) => run.notifications.push({ title, subtitle, content }) },
    $httpClient: Object.fromEntries(
      ["get", "post", "put", "patch", "delete"].map((method) => [
        method,
        (options, callback) => {
          run.httpCalls.push({ method, ...options });
          const { error = null, status = 200, body = "" } = httpReply ?? {};
          callback(error, error ? undefined : { status, headers: {} }, body);
        },
      ]),
    ),
    $done: (value) => ((run.doneWith = value), run.doneCount++),
    console,
  };
  if (request) context.$request = request;
  vm.runInNewContext(source, context);
  return run;
}

test("擷取：把請求的 Cookie 存起來並通知", () => {
  const run = runLoonScript({ request: { url: "https://example.com/api/user/profile", headers: { cookie: "sid=abc" } } });
  assert.equal(run.store.example_checkin_cookie, "sid=abc");
  assert.equal(run.notifications.length, 1);
  // doneWith 在 vm 沙箱內建立，原型跟測試這邊不同，deepStrictEqual 會判不等，所以改比 JSON
  assert.equal(JSON.stringify(run.doneWith), "{}");
  assert.equal(run.httpCalls.length, 0);
});

test("擷取：Cookie 沒變就不重複通知", () => {
  const run = runLoonScript({
    request: { url: "https://example.com/api/user/profile", headers: { Cookie: "sid=abc" } },
    store: { example_checkin_cookie: "sid=abc" },
  });
  assert.equal(run.notifications.length, 0);
  assert.equal(run.doneCount, 1);
});

test("簽到：沒有 Cookie 時不發請求，通知去擷取", () => {
  const run = runLoonScript();
  assert.equal(run.httpCalls.length, 0);
  assert.match(run.notifications[0].content, /尚未擷取 Cookie/);
  assert.equal(run.doneCount, 1);
});

test("簽到：帶 Cookie、關閉 insecure，成功時通知成功", () => {
  const run = runLoonScript({
    store: { example_checkin_cookie: "sid=abc" },
    httpReply: { status: 200, body: JSON.stringify({ success: true, message: "+10 點" }) },
  });
  assert.equal(run.httpCalls.length, 1);
  const call = run.httpCalls[0];
  assert.equal(call.method, "post");
  assert.equal(call.url, "https://example.com/api/checkin");
  assert.equal(call.headers.Cookie, "sid=abc");
  assert.equal(call.insecure, false);
  assert.deepEqual(run.notifications[0], { title: "範例站", subtitle: "簽到成功", content: "+10 點" });
  assert.equal(run.doneCount, 1);
});

test("簽到：401 時提示 Cookie 失效", () => {
  const run = runLoonScript({ store: { example_checkin_cookie: "sid=old" }, httpReply: { status: 401, body: "" } });
  assert.equal(run.notifications[0].subtitle, "簽到失敗");
  assert.match(run.notifications[0].content, /Cookie 失效/);
});

test("簽到：網路錯誤時通知錯誤內容", () => {
  const run = runLoonScript({ store: { example_checkin_cookie: "sid=abc" }, httpReply: { error: "timeout" } });
  assert.deepEqual(run.notifications[0], { title: "範例站", subtitle: "簽到失敗", content: "timeout" });
  assert.equal(run.doneCount, 1);
});
