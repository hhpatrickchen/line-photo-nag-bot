import { test } from "node:test";
import assert from "node:assert/strict";
import { handleEvent, dailyCheck, parseTime } from "../src/bot.js";
import { taipeiDate } from "../src/date.js";
import { pickTier } from "../src/messages.js";

function fakes() {
  const db = new Map();
  const sent = [];
  const store = {
    get: async (g) => db.get(g) ?? null,
    put: async (g, c) => void db.set(g, c),
    del: async (g) => void db.delete(g),
    listGroupIds: async () => [...db.keys()],
  };
  const line = {
    reply: async (t, m) => void sent.push({ kind: "reply", m }),
    push: async (to, m) => void sent.push({ kind: "push", to, m }),
    memberName: async () => "小嘟",
  };
  return { db, sent, store, line };
}
const at = (iso) => new Date(iso); // UTC
const G = "Cgroup", T = "Utarget", O = "Uother";
const textEv = (text, userId = O, mention) => ({
  type: "message", replyToken: "r", source: { type: "group", groupId: G, userId },
  message: { type: "text", text, mention },
});
const imgEv = (userId) => ({
  type: "message", replyToken: "r", source: { type: "group", groupId: G, userId }, message: { type: "image" },
});

test("台北日期：UTC 16:30 已經是隔天", () => {
  assert.equal(taipeiDate(at("2026-12-14T16:30:00Z")), "2026-12-15");
  assert.equal(taipeiDate(at("2026-12-14T15:59:00Z")), "2026-12-14");
});

test("parseTime", () => {
  assert.equal(parseTime("21:00"), 1260);
  assert.equal(parseTime("9:05"), 545);
  assert.equal(parseTime("22：30"), 1350);
  assert.equal(parseTime("25:00"), null);
});

test("tier 隨天數升級", () => {
  assert.equal(pickTier(1).minDays, 1);
  assert.equal(pickTier(5).minDays, 4);
  assert.equal(pickTier(10).minDays, 7);
  assert.equal(pickTier(100).minDays, 14);
});

test("完整流程：設定、到點才嗆、傳照片後停止、越拖越嗆", async () => {
  const f = fakes();
  const now = at("2026-12-14T04:00:00Z"); // 台北 12:00
  await handleEvent(textEv("/設定目標 @小嘟", O, { mentionees: [{ type: "user", userId: T }] }), { ...f, now });
  assert.equal(f.db.get(G).targetUserId, T);
  assert.equal(f.db.get(G).checkTime, "21:00");

  await handleEvent(textEv("/時間 22:30"), { ...f, now });
  assert.equal(f.db.get(G).checkTime, "22:30");

  // 台北 22:00 還沒到點
  assert.deepEqual(await dailyCheck({ ...f, now: at("2026-12-14T14:00:00Z") }), []);
  // 台北 22:30 到點，第 1 天
  assert.deepEqual(await dailyCheck({ ...f, now: at("2026-12-14T14:30:00Z") }), [{ groupId: G, missed: 1 }]);
  const push = f.sent.at(-1);
  assert.equal(push.m[0].type, "textV2");
  assert.equal(push.m[0].substitution.user.mentionee.userId, T);
  // 同一天不重複嗆
  assert.deepEqual(await dailyCheck({ ...f, now: at("2026-12-14T15:00:00Z") }), []);

  // 別人傳照片不算
  await handleEvent(imgEv(O), { ...f, now: at("2026-12-15T02:00:00Z") });
  // 12/15、12/16 都沒傳 → 第 3 天
  const r = await dailyCheck({ ...f, now: at("2026-12-16T14:40:00Z") });
  assert.deepEqual(r, [{ groupId: G, missed: 3 }]);

  // 12/17 本人傳了 → 有歡迎回來的回覆，當晚不嗆
  const n = f.sent.length;
  await handleEvent(imgEv(T), { ...f, now: at("2026-12-17T03:00:00Z") });
  assert.equal(f.db.get(G).lastPhotoDate, "2026-12-17");
  assert.equal(f.sent.length, n + 1);
  assert.deepEqual(await dailyCheck({ ...f, now: at("2026-12-17T15:00:00Z") }), []);
});

test("/我就是目標 與 /取消", async () => {
  const f = fakes();
  await handleEvent(textEv("/我就是目標", T), f);
  assert.equal(f.db.get(G).targetUserId, T);
  await handleEvent(textEv("/取消"), f);
  assert.equal(f.db.has(G), false);
});

test("@ 不到人時給提示", async () => {
  const f = fakes();
  await handleEvent(textEv("/設定目標 小嘟"), f);
  assert.equal(f.db.has(G), false);
  assert.match(f.sent[0].m[0].text, /抓不到/);
});
