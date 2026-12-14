// 台灣沒有日光節約時間，固定 UTC+8，所以直接位移即可，不需要時區函式庫。
const TAIPEI_OFFSET_MS = 8 * 60 * 60 * 1000;

/** 回傳台北時間的日期字串 YYYY-MM-DD */
export function taipeiDate(now = new Date()) {
  return new Date(now.getTime() + TAIPEI_OFFSET_MS).toISOString().slice(0, 10);
}

/** 兩個 YYYY-MM-DD 之間差幾天（b - a） */
export function daysBetween(a, b) {
  const ms = Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z");
  return Math.round(ms / 86400000);
}

/** 某日期往前/往後 n 天 */
export function addDays(dateStr, n) {
  const d = new Date(Date.parse(dateStr + "T00:00:00Z") + n * 86400000);
  return d.toISOString().slice(0, 10);
}

/** 台北時間現在是一天中的第幾分鐘 */
export function taipeiMinutes(now = new Date()) {
  const d = new Date(now.getTime() + TAIPEI_OFFSET_MS);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}
