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

## 部署步驟（全程用 iPhone 就能做）

不需要電腦。程式由 GitHub Actions 自動部署到 Cloudflare，你只要用手機的 Safari 拿到 4 組憑證、填進 GitHub 就好。

> 小技巧：LINE 和 Cloudflare 的管理網頁在手機上要切成桌面版才找得到選項。做法是在 Safari 網址列左邊點「大小」，選「要求桌面版網站」。

### 1. 建 LINE 官方帳號

現在 LINE Developers 已經不能直接建 Messaging API channel，要先建官方帳號。

1. 打開 [entry.line.biz/start/tw](https://entry.line.biz/start/tw/)，建立一個 LINE 官方帳號（免費方案就好）。
   - 如果你從 LINE Developers 點按鈕，被導到日本的 lycbiz 網站，不用理它，直接用上面這個網址。
2. 打開 [manager.line.biz](https://manager.line.biz/)（記得切桌面版）→ 選你的帳號 → 右上角 **設定**：
   - **Messaging API** → **啟用 Messaging API** → 選一個 Provider（沒有就新建一個）。
   - 啟用後同一頁會出現 **Channel secret**，複製起來貼到備忘錄。✅ 憑證 1
   - **帳號設定** → **允許加入群組** 打開。
   - **回應設定**：**Webhook 開啟**、**自動回應訊息關閉**（不然會跟機器人搶話）。
3. 打開 [LINE Developers Console](https://developers.line.biz/console/) → 選剛剛的 Provider → 點這個官方帳號的 channel → **Messaging API** 分頁 → 拉到最下面 **Channel access token** 按 **Issue**，複製。✅ 憑證 2

### 2. Cloudflare 拿 2 組憑證

已經有 Cloudflare 帳號就直接用，跟帳號裡其他 Worker（例如 line-trend-bot）可以共存。沒有帳號就到 [dash.cloudflare.com](https://dash.cloudflare.com/sign-up) 免費註冊。

1. **Account ID**：左邊選單 **Workers & Pages** → 點任何一個 Worker，網址列 `dash.cloudflare.com/` 後面那串 32 碼英數字就是。複製。✅ 憑證 3
   - 帳號裡還沒有任何 Worker 的話，Workers & Pages 頁面右側也會顯示 Account ID。
2. **API Token**：右上角頭像 → **My Profile** → **API Tokens** → **Create Token** → 範本選 **Edit Cloudflare Workers** → **Use template**：
   - **Account Resources** 那一列的「Select...」**一定要選你自己的帳號**，沒選會出現紅字錯誤。
   - **Zone Resources** 選 **All zones**。
   - **Continue to summary** → **Create Token**，複製（只會顯示一次）。✅ 憑證 4

### 3. 把 4 組憑證填進 GitHub

1. 用 Safari 打開這個 repo → **Settings** → 左邊 **Secrets and variables** → **Actions**。
2. 按 **New repository secret**，名稱要一字不差，填 4 次：

| Name | 值 |
|---|---|
| `LINE_CHANNEL_SECRET` | 憑證 1：LINE 的 Channel secret |
| `LINE_CHANNEL_ACCESS_TOKEN` | 憑證 2：LINE 的 Channel access token |
| `CLOUDFLARE_ACCOUNT_ID` | 憑證 3：Cloudflare 的 Account ID |
| `CLOUDFLARE_API_TOKEN` | 憑證 4：Cloudflare 的 API Token |

> 憑證只填在這裡，不要貼進程式碼、聊天或任何地方。填完把備忘錄裡的刪掉。

### 4. 部署

1. repo 上方點 **Actions** → 左邊 **Deploy to Cloudflare** → 右邊 **Run workflow** → **Run workflow**。
2. 等 1–2 分鐘出現綠色勾勾，點進那次執行，**Summary** 會寫出 **Webhook URL**（像 `https://line-photo-nag-bot.xxx.workers.dev`），複製起來。
3. 之後 main 分支只要有更新（例如改台詞），就會自動重新部署。

**部署被擋住、出現「recent account payments have failed or your spending limit…」？**
這是私人 repo 的 GitHub Actions 免費額度用完，或帳號付款有問題。最簡單的解法是把 repo 改成公開：**Settings** → 拉到最下面 **Change visibility** → **Make public**。公開 repo 的 Actions 不吃額度。這個 repo 裡沒有任何憑證（都放在 Secrets，公開後別人也看不到），所以公開是安全的。改完回 Actions 重新 Run workflow。

### 5. 接上 LINE

1. LINE Developers Console → 你的 channel → **Messaging API** 分頁 → **Webhook URL** 貼上剛剛的網址 → **Update** → **Verify**，要顯示 Success。
2. 同一頁打開 **Use webhook**。
3. 用同一頁的 QR code 在 LINE 加機器人好友，再把它邀進群組。
4. 在群組打 `/設定目標 @某人`，再打 `/嗆一下`，有回應就成功了 🎉

### 把機器人移出群組

群組右上角選單 → **成員** → **編輯** → 選機器人 → **刪除**。機器人離開時會自動清掉這個群組的設定。

### 改台詞

在 GitHub 網頁打開 `src/messages.js` → 右上鉛筆圖示編輯 → **Commit changes**，存檔後會自動重新部署。

## 假設與限制

- **只算「照片」**：LINE 的 image 訊息（含一次傳多張）。影片、檔案、貼圖、相簿（記事本）不算。要算影片的話把 `bot.js` 的 `msg.type === "image"` 改成也接受 `"video"`。
- **「一天」以台灣時間 00:00–23:59 計算**。
- **檢查時間每 5 分鐘對一次**，所以實際提醒會在設定時間後 0–5 分鐘內送出。最晚設 23:50，避免跨日。
- **@ 抓不到 ID**：LINE 只在對方同意提供個人資料時才給 userId。如果 `/設定目標 @某人` 失敗，請本人輸入 `/我就是目標`。
- **推播額度**：每天的提醒用 push 訊息，會吃官方帳號免費方案的每月額度；一個群組一天最多 1 則，約 30 則/月。其他指令和「復活」回覆都用 reply，不吃額度。免費額度數字 LINE 會調整，以 Official Account Manager 顯示為準。
- **機器人加入前的照片不算**：剛設定目標時，基準日設成「昨天」，所以當天晚上沒傳就算第 1 天。
- 台詞原則：嗆「不傳照片」這件事，不攻擊外表、家人或身分。
