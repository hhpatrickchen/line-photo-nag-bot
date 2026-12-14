// 提醒台詞。{user} 會被換成 @目標本人（LINE 的 mention），{days} 換成連續沒上傳天數。
// 原則：嗆行為（不傳照片），不嗆人本身（外表、家人、身分）。想改台詞直接改這個檔就好。

export const TIERS = [
  {
    minDays: 1,
    lines: [
      "{user} 今天的照片呢？👀 還有時間，快點傳一張。",
      "叮咚～{user} 今日照片尚未到貨，請盡速出貨 📦",
      "{user} 今天還沒傳照片喔，我先溫柔提醒，明天就不一定了 🙂",
    ],
  },
  {
    minDays: 2,
    lines: [
      "{user} 連續 {days} 天沒照片了，手機是被沒收了嗎？",
      "{user} 第 {days} 天，群組已經開始懷疑你是不是還活著 🤔",
      "{user} 兩天沒照片，我的耐心正在以肉眼可見的速度下降 📉",
    ],
  },
  {
    minDays: 3,
    lines: [
      "{user} 靠北喔，{days} 天了！一張照片是有多難？相機是要先去考駕照才能開嗎？",
      "{user} 第 {days} 天沒照片，你是在閉關修煉還是被外星人抓走？👽",
      "{user} {days} 天沒傳，群組的大家都在等，你很會吊胃口欸。",
    ],
  },
  {
    minDays: 4,
    lines: [
      "{user} 第 {days} 天了！拍個天花板也好啊，天花板都比你勤勞，它每天都在。",
      "{user} 連續 {days} 天零照片，你的相簿是不是比我的存款還空？",
      "{user} {days} 天了大哥/大姐，隨便拍一張早餐、拍一隻貓、拍你的腳都好啦 🙏",
      "{user} 我每天準時來催，你每天準時已讀不回，我們這樣算不算一種默契？",
    ],
  },
  {
    minDays: 7,
    lines: [
      "{user} 整整 {days} 天沒照片！一週了！靠北這已經不是忘記，是叛變了吧？",
      "🚨 協尋公告 🚨 {user} 已連續 {days} 天未上傳照片，如有目擊請拍照回傳（順便幫忙傳）。",
      "{user} 第 {days} 天，我已經準備好寫你的失蹤人口海報了，照片欄就空白吧，反正你也不給。",
      "{user} {days} 天了，蝸牛都爬到台南了，你的照片還在路上 🐌",
    ],
  },
  {
    minDays: 14,
    lines: [
      "{user} 第 {days} 天。我不生氣，我只是很失望。（其實很氣）",
      "{user} 連續 {days} 天沒照片，這個群組已經可以改名叫「等你傳照片」了。",
      "{user} {days} 天！！你知道這段時間我每天晚上都在這裡等嗎？我是機器人我都快長白頭髮了。",
      "{user} 第 {days} 天，恭喜解鎖成就【傳說級失蹤者】🏆 解除方式：傳一張照片，就一張。",
    ],
  },
];

// 目標本人終於傳照片時的回覆（用 reply，不吃推播額度）
export const WELCOME_BACK = [
  "{user} 終於傳了！！斷了 {days} 天，大家給他拍拍手 👏",
  "喔喔喔 {user} 復活了！消失 {days} 天的照片終於來了 🎉",
  "{user} 好啦，{days} 天的帳先記著，今天先放過你 😤",
];

export function pickTier(days) {
  let tier = TIERS[0];
  for (const t of TIERS) if (days >= t.minDays) tier = t;
  return tier;
}

/** 依天數挑一句台詞。rand 可注入以便測試。 */
export function nagText(days, rand = Math.random) {
  const lines = pickTier(days).lines;
  return lines[Math.floor(rand() * lines.length)].replaceAll("{days}", String(days));
}

export function welcomeBackText(days, rand = Math.random) {
  return WELCOME_BACK[Math.floor(rand() * WELCOME_BACK.length)].replaceAll("{days}", String(days));
}

/**
 * 把含 {user} 的文字轉成 LINE textV2 訊息，{user} 會變成真的 @mention。
 * 沒有 userId 時退回一般文字。
 */
export function toLineMessage(text, userId, fallbackName = "你") {
  if (!userId) return { type: "text", text: text.replaceAll("{user}", fallbackName) };
  return {
    type: "textV2",
    text,
    substitution: {
      user: { type: "mention", mentionee: { type: "user", userId } },
    },
  };
}
