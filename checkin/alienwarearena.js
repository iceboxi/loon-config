// Alienware Arena 每日造訪：response 規則觸發時擷取已登入的 Cookie 與 User-Agent；cron 觸發後隨機延遲再重新載入 control-center，並在通知裡附上本月登入天數。
// 不變條件：只在 control-center 回 200（已登入）時擷取；送出 Cookie 的請求一律 insecure: false。

const TITLE = "Alienware Arena";
const PAGE_URL = "https://www.alienwarearena.com/control-center";
const ARP_STATUS_URL = "https://www.alienwarearena.com/api/v1/users/arp/status";
const COOKIE_KEY = "alienwarearena_cookie";
const USER_AGENT_KEY = "alienwarearena_user_agent";

function headerValue(headers, name) {
  const key = Object.keys(headers || {}).find((k) => k.toLowerCase() === name);
  return key ? headers[key] : null;
}

function captureSession() {
  const cookie = headerValue($request.headers, "cookie");
  if (!cookie) return $done({});
  const userAgent = headerValue($request.headers, "user-agent");
  if (userAgent) $persistentStore.write(userAgent, USER_AGENT_KEY);
  if (cookie !== $persistentStore.read(COOKIE_KEY)) {
    $persistentStore.write(cookie, COOKIE_KEY);
    $notification.post(TITLE, "已更新 Cookie", "之後會依排程自動造訪 control-center");
  }
  $done({});
}

function pageProblem(status, headers, html) {
  const location = headerValue(headers, "location") || "";
  if (status >= 300 && status < 400 && /\/login/.test(location)) {
    return "Cookie 失效，請用 Safari 開一次 control-center 重新擷取";
  }
  if (status !== 200) return `HTTP ${status}`;
  if (!/var\s+user_is_logged_in\s*=\s*true/.test(html)) {
    return "頁面顯示未登入，請用 Safari 開一次 control-center 重新擷取";
  }
  return null;
}

function loginDayText(error, response, body) {
  try {
    if (error || response.status !== 200) throw new Error();
    return `本月第 ${JSON.parse(body).calendar.current_day.count} 天`;
  } catch (_) {
    return "無法讀取本月天數";
  }
}

function visit() {
  const cookie = $persistentStore.read(COOKIE_KEY);
  if (!cookie) {
    $notification.post(TITLE, "造訪失敗", "尚未擷取 Cookie，請先用 Safari 登入並開啟 control-center");
    return $done();
  }
  const headers = { Cookie: cookie };
  const userAgent = $persistentStore.read(USER_AGENT_KEY);
  if (userAgent) headers["User-Agent"] = userAgent;
  const request = (url) => ({
    url,
    headers,
    timeout: 15000,
    // 關掉自動轉址：Cookie 失效時網站回 302 到 /login，要看得到這個 302 才能判斷
    "auto-redirect": false,
    // Loon 的 $httpClient 預設 insecure: true（接受不受信任的憑證），帶 Cookie 時必須關掉
    insecure: false,
  });

  $httpClient.get(request(PAGE_URL), (pageError, page, html) => {
    const problem = pageError ? String(pageError) : pageProblem(page.status, page.headers, String(html));
    if (problem) {
      $notification.post(TITLE, "造訪失敗", problem);
      return $done();
    }
    $httpClient.get(request(ARP_STATUS_URL), (apiError, api, body) => {
      $notification.post(TITLE, "今日造訪完成", loginDayText(apiError, api, String(body)));
      $done();
    });
  });
}

function randomDelayMs() {
  const argument = typeof $argument === "object" && $argument ? $argument : {};
  const maxMinutes = Number(argument.max_delay_minutes) || 0;
  return Math.floor(Math.random() * maxMinutes * 60 * 1000);
}

if (typeof $request !== "undefined") captureSession();
else setTimeout(visit, randomDelayMs());
