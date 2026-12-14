// GitHub Actions 用：找不到 KV namespace 就建一個，然後把 id 填進 wrangler.toml。
// 這樣使用者不用在電腦上跑 wrangler 指令。
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const TITLE = "line-photo-nag-bot-kv";
const wrangler = (...args) =>
  execFileSync("npx", ["wrangler", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });

export function findId(listOutput, title) {
  const start = listOutput.indexOf("[");
  if (start < 0) return null;
  const list = JSON.parse(listOutput.slice(start, listOutput.lastIndexOf("]") + 1));
  return list.find((ns) => ns.title === title || ns.title.endsWith(title))?.id ?? null;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  let id = findId(wrangler("kv", "namespace", "list"), TITLE);
  if (!id) {
    console.log(`建立 KV namespace ${TITLE}`);
    wrangler("kv", "namespace", "create", TITLE);
    id = findId(wrangler("kv", "namespace", "list"), TITLE);
  }
  if (!id) throw new Error("找不到也建不了 KV namespace，請檢查 API token 有沒有 Workers KV Storage 編輯權限");
  const toml = readFileSync("wrangler.toml", "utf8").replace(/^id = ".*"$/m, `id = "${id}"`);
  writeFileSync("wrangler.toml", toml);
  console.log(`KV namespace id: ${id}`);
}
