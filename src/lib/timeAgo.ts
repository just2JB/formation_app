import { t } from "@/model/i18n";

export function timeAgo(value: string | number | Date) {
  const at = new Date(value);
  if (!Number.isFinite(at.getTime())) return "";
  const min = Math.floor(Math.max(0, Date.now() - at.getTime()) / 60000);
  if (min < 1) return t("방금");
  if (min < 60) return t("{n}분 전", { n: min });
  const hour = Math.floor(min / 60);
  if (hour < 24) return t("{n}시간 전", { n: hour });
  const day = Math.floor(hour / 24);
  if (day < 30) return t("{n}일 전", { n: day });
  return t("{m}월 {d}일", { m: at.getMonth() + 1, d: at.getDate() });
}
