# 催照片 LINE 機器人 🐌📸

在 LINE 群組裡盯一個人每天有沒有傳照片。到了設定的時間還沒傳，就 @ 他提醒；連續越多天沒傳，講話越靠北。

## 群組內指令

| 指令 | 作用 |
|---|---|
| `/設定目標 @某人` | 指定要盯的人（要真的 @ 到） |
| `/我就是目標` | 本人自己報名（@ 抓不到 ID 時用這個） |
| `/時間 22:30` | 改每天檢查時間（台灣時間，24 小時制，預設 21:00，最晚 23:50） |
| `/狀態` | 看上次傳照片日期、今晚是第幾天 |
| `/嗆一下` | 立刻預覽今天會講的話（用回覆，不吃推播額度） |
| `/取消` | 停止盯人 |
| `/說明` | 列出指令 |

一個群組盯一個人。不同群組可以各自設定。

## 嗆度分級

| 連續沒傳 | 語氣 |
|---|---|
| 第 1 天 | 溫柔提醒 |
| 第 2 天 | 開始酸 |
| 第 3 天 | 靠北模式 |
| 第 4–6 天 | 嗆到拍天花板也好 |
| 第 7–13 天 | 協尋公告等級 |
| 第 14 天起 | 傳說級失蹤者 |

目標斷了 2 天以上終於傳照片時，機器人會回一句「終於復活了」。台詞全部在 `src/messages.js`，直接改就好。

## 架構

- **Cloudflare Workers**（免費方案）：一個網址接 LINE webhook，加上每 5 分鐘一次的 Cron 排程。
- **Cloudflare KV**：每個群組存一筆 `{ 目標 userId, 名字, 檢查時間, 上次傳照片日期, 上次嗆的日期 }`。
- **偵測照片**：webhook 收到 `message.type === "image"` 且傳送者是目標本人，就把「上次傳照片日期」設成今天（台灣時間）。
- **提醒**：排程發現已過該群組的檢查時間、今天沒傳、今天還沒嗆過 → 用 push 訊息 @ 本人。每群組一天最多一則。

## 部署步驟（Mac）

需要先裝 Node.js 18 以上（`brew install node`）。

### 1. 建 LINE 官方帳號與 Messaging API channel

1. 到 [LINE Developers Console](https://developers.line.biz/console/) 建 Provider → 建 **Messaging API** channel（會順便建立官方帳號）。
2. 在 channel 的 **Basic settings** 複製 **Channel secret**。
3. 在 **Messaging API** 分頁最下面發行 **Channel access token (long-lived)** 並複製。
4. 到 [LINE Official Account Manager](https://manager.line.biz/) → 設定 → 回應設定：
   - **Webhook：開啟**
   - **自動回應訊息：關閉**（不然會跟機器人搶話）
   - 帳號設定 → **允許加入群組**：開啟

> 這兩串憑證只貼進下一步的 `wrangler secret put`，不要寫進程式碼或傳給任何人。

### 2. 部署到 Cloudflare

```bash
cd line-photo-bot
npm install
npx wrangler login                       # 開瀏覽器登入 Cloudflare（沒帳號就免費註冊）
npx wrangler kv namespace create BOT_KV  # 把印出的 id 貼到 wrangler.toml 的 REPLACE_WITH_YOUR_KV_ID
npx wrangler secret put LINE_CHANNEL_SECRET        # 貼 Channel secret
npx wrangler secret put LINE_CHANNEL_ACCESS_TOKEN  # 貼 access token
npx wrangler deploy
```

部署完會印出網址，例如 `https://line-photo-nag-bot.<你的子網域>.workers.dev`。

### 3. 接上 LINE

1. 回 LINE Developers Console → Messaging API 分頁 → **Webhook URL** 填上面的網址 → 按 **Verify**，要顯示 Success。
2. 打開 **Use webhook**。
3. 用手機掃 channel 的 QR code 加機器人好友，再把它拉進群組。
4. 在群組輸入 `/設定目標 @某人`，再輸入 `/嗆一下` 確認有反應。

### 看 log / 改台詞

```bash
npm run logs      # 即時看 Worker log
npm test          # 跑測試
npx wrangler deploy  # 改完重新部署
```

## 假設與限制

- **只算「照片」**：LINE 的 image 訊息（含一次傳多張）。影片、檔案、貼圖、相簿（記事本）不算。要算影片的話把 `bot.js` 的 `msg.type === "image"` 改成也接受 `"video"`。
- **「一天」以台灣時間 00:00–23:59 計算**。
- **檢查時間每 5 分鐘對一次**，所以實際提醒會在設定時間後 0–5 分鐘內送出。最晚設 23:50，避免跨日。
- **@ 抓不到 ID**：LINE 只在對方同意提供個人資料時才給 userId。如果 `/設定目標 @某人` 失敗，請本人輸入 `/我就是目標`。
- **推播額度**：每天的提醒用 push 訊息，會吃官方帳號免費方案的每月額度；一個群組一天最多 1 則，約 30 則/月。其他指令和「復活」回覆都用 reply，不吃額度。免費額度數字 LINE 會調整，以 Official Account Manager 顯示為準。
- **機器人加入前的照片不算**：剛設定目標時，基準日設成「昨天」，所以當天晚上沒傳就算第 1 天。
- 台詞原則：嗆「不傳照片」這件事，不攻擊外表、家人或身分。
