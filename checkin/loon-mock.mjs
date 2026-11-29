// 在 node:vm 裡用模擬的 Loon 全域物件執行腳本，記錄 store、通知、HTTP 呼叫與 $done。
// httpReply 可以是固定回應物件，或 (call, index) => 回應 的函式；setTimeout 會記下延遲並立即執行；random 用來固定 Math.random。
import vm from "node:vm";

// vm 沙箱建立的物件原型跟測試這邊不同，assert.deepStrictEqual 會判不等，所以複製回測試的 realm
const toTestRealm = (value) => (value === undefined ? undefined : structuredClone(value));

export function runLoonScript(source, { request, response, argument, store = {}, httpReply, random } = {}) {
  const run = { store: { ...store }, notifications: [], httpCalls: [], timerDelays: [], doneWith: undefined, doneCount: 0 };
  const context = {
    setTimeout: (callback, delay, ...args) => (run.timerDelays.push(delay), callback(...args)),
    Math: random ? Object.assign(Object.create(Math), { random }) : Math,
    $persistentStore: {
      read: (key) => run.store[key] ?? null,
      write: (value, key) => ((run.store[key] = value), true),
    },
    $notification: {
      post: (title, subtitle, content, attach) =>
        run.notifications.push({ title, subtitle, content, ...(attach !== undefined && { attach: toTestRealm(attach) }) }),
    },
    $httpClient: Object.fromEntries(
      ["get", "post", "put", "patch", "delete"].map((method) => [
        method,
        (options, callback) => {
          run.httpCalls.push({ method, ...options });
          const reply = typeof httpReply === "function" ? httpReply(options, run.httpCalls.length - 1) : httpReply;
          const { error = null, status = 200, headers = {}, body = "" } = reply ?? {};
          callback(error, error ? undefined : { status, headers }, body);
        },
      ]),
    ),
    $done: (value) => ((run.doneWith = toTestRealm(value)), run.doneCount++),
    console,
  };
  if (argument !== undefined) context.$argument = argument;
  if (request) context.$request = request;
  if (response) context.$response = response;
  vm.runInNewContext(source, context);
  return run;
}
