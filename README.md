# loon-config

個人 Loon 設定備份：無代理去廣告 config、SideStore 迴環 plugin、每日簽到範本。

| 路徑 | 用途 |
|---|---|
| `config/Loon_NoProxy_Adblock.conf` | 主設定，iOS / tvOS 共用 |
| `plugins/SideStore_Loopback.lpx` | 取代 LocalDevVPN，需要 Loon 3.5.3 (Build 1007) 以上 |
| `plugins/YouTube_Music.lpx` | 只把 YouTube Music 交給 Maasea 腳本（去廣告、背景播放），YouTube App 交給 devchristian |
| `plugins/YouTube_QUIC_Fallback.lpx` | 擋 YouTube 的 QUIC、逼它走 TCP，讓 MitM 腳本看得到流量 |
| `plugins/YouTube_QUIC_Fallback_tvOS.lpx` | 同上的 Apple TV 版，config 預設關閉 |
| `checkin/AlienwareArena.lpx` | Alienware Arena 每日造訪 control-center、新 Giveaway 通知 |
| `checkin/` | 每日簽到範本：plugin、腳本、測試 |

## 使用

- Plugin：Loon → 配置 → 插件 → `+` → 填 raw 網址，例如
  `https://raw.githubusercontent.com/iceboxi/loon-config/main/plugins/SideStore_Loopback.lpx`
- Config：`[Mitm]` 的憑證刻意留空。不要整份匯入蓋掉現有設定，否則要重新產生並信任 MITM 憑證；只貼 `[Mitm]` 以外的段落。

## 開發

```sh
git config core.hooksPath .githooks   # clone 後執行一次：擋下 ca-p12 / ca-passphrase 有值的 commit
node --test                           # 用模擬的 Loon API 跑簽到腳本測試
```

## 授權

`config/Loon_NoProxy_Adblock.conf` 改自 [可莉的無代理去廣告範本](https://github.com/luestr/ProxyResource/blob/main/Tool/Loon/Lcf/zh-CN/Loon_Adblock_No_Proxy_Config_By_iKeLee.lcf)，依原作採用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)。
