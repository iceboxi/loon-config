// 每日簽到範本：同一支腳本有兩種觸發方式。由 request 規則觸發時擷取 Cookie，由 cron 觸發時送出簽到。
// 不變條件：Cookie 只存在 $persistentStore；送出 Cookie 的請求一律 insecure: false。

const SITE = {
  name: "範例站",
  cookieKey: "example_checkin_cookie",
  checkinRequest: {
    url: "https://example.com/api/checkin",
    method: "post",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  },
  readResult(status, body) {
    let json = null;
    try {
      json = JSON.parse(body);
    } catch (_) {}
    if (status === 200 && json && json.success) return { ok: true, message: json.message || "簽到成功" };
    if (status === 401 || status === 403) return { ok: false, message: "Cookie 失效，請重新開啟網站擷取" };
    return { ok: false, message: `HTTP ${status}：${String(body).slice(0, 100)}` };
  },
};

function headerValue(headers, name) {
  const key = Object.keys(headers || {}).find((k) => k.toLowerCase() === name);
  return key ? headers[key] : null;
}

function captureCookie() {
  const cookie = headerValue($request.headers, "cookie");
  if (!cookie) return $done({});
  if (cookie !== $persistentStore.read(SITE.cookieKey)) {
    $persistentStore.write(cookie, SITE.cookieKey);
    $notification.post(SITE.name, "已更新 Cookie", "之後會依排程自動簽到");
  }
  $done({});
}

function checkin() {
  const cookie = $persistentStore.read(SITE.cookieKey);
  if (!cookie) {
    $notification.post(SITE.name, "簽到失敗", "尚未擷取 Cookie，請先開啟網站一次");
    return $done();
  }
  const { method, ...request } = SITE.checkinRequest;
  const options = {
    ...request,
    headers: { ...request.headers, Cookie: cookie },
    timeout: 10000,
    // Loon 的 $httpClient 預設 insecure: true（接受不受信任的憑證），帶 Cookie 時必須關掉，避免被中間人截走
    insecure: false,
  };
  $httpClient[method](options, (error, response, data) => {
    const result = error ? { ok: false, message: String(error) } : SITE.readResult(response.status, data);
    $notification.post(SITE.name, result.ok ? "簽到成功" : "簽到失敗", result.message);
    $done();
  });
}

if (typeof $request !== "undefined") captureCookie();
else checkin();
