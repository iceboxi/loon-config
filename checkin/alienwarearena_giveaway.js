// Alienware Arena 新 giveaway 通知：觸發後隨機延遲 0–5 分鐘，讀 /ucf/Giveaway 302 到的最新 giveaway，ID 跟上次記下的不同就通知。
// 不變條件：只讀 302 的 Location，不帶 Cookie；檢查失敗只寫 log，不發通知，避免定時洗版。

const TITLE = "Alienware Arena Giveaway";
const SITE = "https://www.alienwarearena.com";
const LATEST_URL = `${SITE}/ucf/Giveaway`;
const LAST_ID_KEY = "alienwarearena_last_giveaway_id";
const MAX_DELAY_MINUTES = 5;

function headerValue(headers, name) {
  const key = Object.keys(headers || {}).find((k) => k.toLowerCase() === name);
  return key ? headers[key] : null;
}

function parseGiveaway(location) {
  const match = /\/ucf\/show\/(\d+)\/[^?#]*?([^/?#]+)(?:[?#].*)?$/.exec(location || "");
  if (!match) return null;
  // 不用 new URL()：Loon 的 JavaScriptCore 沒有 URL 這個 Web API
  const url = /^https?:\/\//.test(location) ? location : SITE + location;
  return { id: match[1], title: match[2].replace(/-/g, " "), url };
}

function checkLatest() {
  $httpClient.get({ url: LATEST_URL, timeout: 15000, "auto-redirect": false, insecure: false }, (error, response) => {
    const giveaway = error ? null : parseGiveaway(headerValue(response.headers, "location"));
    if (!giveaway) {
      console.log(`[${TITLE}] 檢查失敗：${error || `HTTP ${response.status}，Location 不是 giveaway 頁面`}`);
      return $done();
    }
    const lastId = $persistentStore.read(LAST_ID_KEY);
    if (giveaway.id !== lastId) {
      $persistentStore.write(giveaway.id, LAST_ID_KEY);
      $notification.post(TITLE, lastId ? "有新的 Giveaway" : "開始追蹤最新 Giveaway", giveaway.title, { openUrl: giveaway.url });
    }
    $done();
  });
}

setTimeout(checkLatest, Math.floor(Math.random() * MAX_DELAY_MINUTES * 60 * 1000));
