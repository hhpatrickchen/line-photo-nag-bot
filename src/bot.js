// 核心邏輯：不直接碰 Cloudflare 或網路，方便測試。
// store: { get(groupId), put(groupId, cfg), del(groupId), listGroupIds() }
// line:  { reply(replyToken, messages), push(to, messages), memberName(groupId, userId) }

import { taipeiDate, taipeiMinutes, daysBetween, addDays } from "./date.js";
import { nagText, welcomeBackText, toLineMessage } from "./messages.js";

const HELP = [
  "📸 催照片機器人指令：",
  "/設定目標 @某人 → 指定要盯的人",
  "/我就是目標 → 盯我自己",
  "/狀態 → 看目前連續幾天沒傳",
  "/時間 21:00 → 改每天檢查時間（台灣時間）",
  "/嗆一下 → 立刻預覽今天的提醒",
  "/取消 → 停止盯人",
].join("\n");

export const DEFAULT_CHECK_TIME = "21:00";

/** "HH:MM" → 一天中的第幾分鐘；格式不對回傳 null */
export function parseTime(str) {
  const m = /^([01]?\d|2[0-3])[:：]([0-5]\d)$/.exec(str.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** 今天為止連續幾天沒傳（今天已傳 = 0） */
export function missedDays(cfg, today) {
  return Math.max(0, daysBetween(cfg.lastPhotoDate, today));
}

export async function handleEvent(event, { store, line, now = new Date(), rand }) {
  const src = event.source || {};
  if (src.type !== "group") {
    if (event.type === "message" && event.replyToken) {
      await line.reply(event.replyToken, [{ type: "text", text: "把我拉進群組才能用喔！\n\n" + HELP }]);
    }
    return;
  }
  const groupId = src.groupId;
  const today = taipeiDate(now);

  if (event.type === "join") {
    await line.reply(event.replyToken, [{ type: "text", text: "大家好，我是催照片機器人 🐌\n\n" + HELP }]);
    return;
  }
  if (event.type === "leave") {
    await store.del(groupId);
    return;
  }
  if (event.type !== "message") return;

  const msg = event.message;
  const cfg = await store.get(groupId);

  // ── 照片：目標本人傳了照片就記錄今天 ──
  if (msg.type === "image") {
    if (!cfg || src.userId !== cfg.targetUserId) return;
    const missed = missedDays(cfg, today);
    if (missed === 0) return; // 今天已經記過了
    await store.put(groupId, { ...cfg, lastPhotoDate: today });
    // 斷了 2 天以上才回來，酸一下（reply 免費，不吃推播額度）
    if (missed >= 3) {
      const text = welcomeBackText(missed - 1, rand);
      await line.reply(event.replyToken, [toLineMessage(text, cfg.targetUserId, cfg.targetName)]);
    }
    return;
  }

  if (msg.type !== "text") return;
  const text = msg.text.trim();
  const say = (t) => line.reply(event.replyToken, [{ type: "text", text: t }]);

  if (text === "/說明" || text === "/help") return say(HELP);

  if (text.startsWith("/設定目標") || text === "/我就是目標") {
    let targetUserId;
    if (text === "/我就是目標") {
      targetUserId = src.userId;
    } else {
      const m = (msg.mention?.mentionees || []).find((x) => x.type !== "all" && x.userId);
      targetUserId = m?.userId;
    }
    if (!targetUserId) {
      return say("抓不到這個人的 ID 😵\n請用「/設定目標 @某人」（要真的 @ 到），或請本人輸入「/我就是目標」。");
    }
    const targetName = (await line.memberName(groupId, targetUserId)) || "目標";
    // 基準設成昨天：今天晚上沒傳就算第 1 天
    const checkTime = cfg?.checkTime || DEFAULT_CHECK_TIME;
    await store.put(groupId, { targetUserId, targetName, checkTime, lastPhotoDate: addDays(today, -1) });
    return say(`好，從今天開始盯「${targetName}」📸\n每天 ${checkTime} 檢查，沒傳照片就開嗆，越拖越嗆。\n（改時間：/時間 22:00）`);
  }

  if (text.startsWith("/時間")) {
    if (!cfg) return say("先用 /設定目標 @某人 指定要盯誰，再設時間。");
    const arg = text.replace("/時間", "").trim();
    const mins = parseTime(arg);
    if (mins === null) return say(`目前檢查時間：${cfg.checkTime || DEFAULT_CHECK_TIME}\n要改的話輸入例如「/時間 22:30」（24 小時制，台灣時間）`);
    if (mins > 23 * 60 + 50) return say("最晚只能設到 23:50，不然會跨日檢查不到 🙏");
    const hhmm = `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
    await store.put(groupId, { ...cfg, checkTime: hhmm });
    return say(`好，之後每天 ${hhmm} 檢查「${cfg.targetName}」有沒有傳照片 ⏰`);
  }

  if (text === "/取消") {
    await store.del(groupId);
    return say("好啦，不盯了。🕊️");
  }

  if (text === "/狀態") {
    if (!cfg) return say("目前沒有在盯任何人。輸入 /設定目標 @某人 開始。");
    const missed = missedDays(cfg, today);
    return say(
      missed === 0
        ? `「${cfg.targetName}」今天已經傳過照片了 ✅`
        : `「${cfg.targetName}」上次傳照片：${cfg.lastPhotoDate}\n今晚若還沒傳，就是連續第 ${missed} 天 🔥`
    );
  }

  if (text === "/嗆一下") {
    if (!cfg) return say("還沒設定目標，要嗆誰？");
    const missed = missedDays(cfg, today);
    if (missed === 0) return say(`「${cfg.targetName}」今天乖乖傳了，沒得嗆 😇`);
    return line.reply(event.replyToken, [toLineMessage(nagText(missed, rand), cfg.targetUserId, cfg.targetName)]);
  }
}

/**
 * 排程（每 5 分鐘跑一次）：每個群組到了自己設定的檢查時間、
 * 今天還沒傳、今天也還沒嗆過 → 推播提醒。
 */
export async function dailyCheck({ store, line, now = new Date(), rand }) {
  const today = taipeiDate(now);
  const nowMins = taipeiMinutes(now);
  const results = [];
  for (const groupId of await store.listGroupIds()) {
    const cfg = await store.get(groupId);
    if (!cfg) continue;
    const missed = missedDays(cfg, today);
    if (missed === 0 || cfg.lastNagDate === today) continue;
    if (nowMins < parseTime(cfg.checkTime || DEFAULT_CHECK_TIME)) continue;
    await line.push(groupId, [toLineMessage(nagText(missed, rand), cfg.targetUserId, cfg.targetName)]);
    await store.put(groupId, { ...cfg, lastNagDate: today });
    results.push({ groupId, missed });
  }
  return results;
}
