import { t } from "./i18n.js";

const KB = 1024;
const MB = KB * 1024;
const GB = MB * 1024;

/** 파일 크기를 짧게: "없음", "1MB 미만", "8.4MB", "240MB", "1.2GB" */
export function formatBytes(bytes) {
  if (!(bytes > 0)) return t("없음");
  if (bytes < MB) return t("1MB 미만");
  if (bytes >= GB) return `${trim(bytes / GB)}GB`;
  // 반올림해서 1024MB 가 되면 GB 로
  const mb = bytes < 100 * MB ? trim(bytes / MB) : String(Math.round(bytes / MB));
  return mb === "1024" ? "1GB" : `${mb}MB`;
}

/** 소수 첫째 자리까지. 딱 떨어지면 소수점을 두지 않는다 */
function trim(n) {
  const fixed = n.toFixed(1);
  return fixed.endsWith(".0") ? fixed.slice(0, -2) : fixed;
}

/** 재생 시간: 65000 → "1:05", 한 시간이 넘으면 "1:02:05" */
export function formatClock(ms) {
  const sec = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  const hour = Math.floor(sec / 3600);
  const min = Math.floor(sec / 60) % 60;
  const two = (n) => String(n).padStart(2, "0");
  return hour > 0 ? `${hour}:${two(min)}:${two(sec % 60)}` : `${min}:${two(sec % 60)}`;
}
