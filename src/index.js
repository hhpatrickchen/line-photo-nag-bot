// Cloudflare Worker 入口：收 LINE webhook + 每 5 分鐘的排程。
import { handleEvent, dailyCheck } from "./bot.js";

const API = "https://api.line.me/v2/bot";

function makeLine(env) {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${env.LINE_CHANNEL_ACCESS_TOKEN}`,
  };
  const call = async (path, body) => {
    const res = await fetch(API + path, { method: "POST", headers, body: JSON.stringify(body) });
    if (!res.ok) console.error("LINE API error", path, res.status, await res.text());
  };
  return {
    reply: (replyToken, messages) => call("/message/reply", { replyToken, messages }),
    push: (to, messages) => call("/message/push", { to, messages }),
    async memberName(groupId, userId) {
      const res = await fetch(`${API}/group/${groupId}/member/${userId}`, { headers });
      if (!res.ok) return null;
      return (await res.json()).displayName;
    },
  };
}

function makeStore(kv) {
  const key = (g) => `group:${g}`;
  return {
    get: (g) => kv.get(key(g), "json"),
    put: (g, cfg) => kv.put(key(g), JSON.stringify(cfg)),
    del: (g) => kv.delete(key(g)),
    async listGroupIds() {
      const ids = [];
      let cursor;
      do {
        const r = await kv.list({ prefix: "group:", cursor });
        ids.push(...r.keys.map((k) => k.name.slice("group:".length)));
        cursor = r.list_complete ? undefined : r.cursor;
      } while (cursor);
      return ids;
    },
  };
}

/** 驗證 LINE 簽章（HMAC-SHA256，base64） */
async function verifySignature(secret, body, signature) {
  if (!signature) return false;
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body));
  const expected = btoa(String.fromCharCode(...new Uint8Array(mac)));
  return expected === signature;
}

export default {
  async fetch(request, env, ctx) {
    if (request.method !== "POST") return new Response("催照片機器人運作中 🐌");
    const body = await request.text();
    const ok = await verifySignature(env.LINE_CHANNEL_SECRET, body, request.headers.get("x-line-signature"));
    if (!ok) return new Response("bad signature", { status: 401 });

    const deps = { store: makeStore(env.BOT_KV), line: makeLine(env) };
    const { events = [] } = JSON.parse(body);
    // 先回 200 給 LINE，事件在背景處理
    ctx.waitUntil(
      Promise.all(events.map((e) => handleEvent(e, deps).catch((err) => console.error(err))))
    );
    return new Response("ok");
  },

  async scheduled(controller, env, ctx) {
    const deps = { store: makeStore(env.BOT_KV), line: makeLine(env) };
    ctx.waitUntil(dailyCheck(deps).then((r) => r.length && console.log("nagged", JSON.stringify(r))));
  },
};
