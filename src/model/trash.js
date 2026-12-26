import { t } from "./i18n.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** 언제 완전히 지워지는지 (웹 FormationTrash.jsx leftText) */
export function leftText(purgeAt, now = Date.now()) {
  const ms = new Date(purgeAt).getTime() - now;
  if (!Number.isFinite(ms)) return "";
  return ms <= DAY_MS ? t("곧 완전히 지워짐") : t("{n}일 남음", { n: Math.ceil(ms / DAY_MS) });
}

/** 언제 누가 지웠는지 */
export function deletedText(deletedAt, by) {
  const d = new Date(deletedAt);
  if (Number.isNaN(d.getTime())) return "";
  const when = t("{m}월 {d}일 지움", { m: d.getMonth() + 1, d: d.getDate() });
  return by ? `${when} (${by})` : when;
}
