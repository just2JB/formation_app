const DAY_MS = 24 * 60 * 60 * 1000;

/** 언제 완전히 지워지는지 (웹 FormationTrash.jsx leftText) */
export function leftText(purgeAt, now = Date.now()) {
  const ms = new Date(purgeAt).getTime() - now;
  if (!Number.isFinite(ms)) return "";
  return ms <= DAY_MS ? "곧 완전히 지워져요" : `${Math.ceil(ms / DAY_MS)}일 뒤 완전히 지워져요`;
}

/** 언제 누가 지웠는지 */
export function deletedText(deletedAt, by) {
  const d = new Date(deletedAt);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getMonth() + 1}월 ${d.getDate()}일 지움${by ? ` (${by})` : ""}`;
}
