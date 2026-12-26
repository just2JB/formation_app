/**
 * 백업 규칙 (순수 함수). 웹 서버 routes/choreography.js 와 같은 값 · 같은 순서.
 * 목록은 늘 새것이 앞. 자동 백업은 최근 것만, 저장한 버전은 지울 때까지.
 */
import { k, t } from "./i18n.js";

export const AUTO_BACKUP_INTERVAL_MS = 10 * 60 * 1000;
export const AUTO_BACKUP_KEEP = 10;
export const MANUAL_BACKUP_MAX = 50;
export const BACKUP_LABEL_MAX = 40;
/** 저절로 붙는 이름. 한국어로 남기고, 보일 때 옮긴다 */
export const BEFORE_RESTORE_LABEL = k("되돌리기 전");
export const BEFORE_UPLOAD_LABEL = k("기기에서 덮어쓰기 전");
export const BEFORE_KEEP_LABEL = k("앱에서 덮어쓰기 전");
const OWN_LABELS = [BEFORE_RESTORE_LABEL, BEFORE_UPLOAD_LABEL, BEFORE_KEEP_LABEL].map(String);

/** 마지막 자동 백업이 10분보다 오래됐나 (없으면 참) */
export function autoBackupDue(list, now) {
  const last = list.find((b) => b.kind === "auto");
  // 기기 시계가 뒤로 갔으면(차이가 음수) 기다리지 않고 남긴다
  const age = last ? now - last.createdAt : Infinity;
  return age < 0 || age >= AUTO_BACKUP_INTERVAL_MS;
}

/** 저장한 버전을 더 넣을 수 있나 */
export function canSaveVersion(list) {
  return list.filter((b) => b.kind === "manual").length < MANUAL_BACKUP_MAX;
}

export function cleanBackupLabel(raw) {
  return String(raw ?? "").trim().slice(0, BACKUP_LABEL_MAX);
}

/**
 * 맨 앞에 하나 넣고, 넘친 자동 백업을 뺀다.
 * @returns {{ list, removed }} removed: 내용 파일까지 지울 것들
 */
export function pushBackup(list, entry) {
  let autos = 0;
  const kept = [];
  const removed = [];
  for (const b of [entry, ...list]) {
    if (b.kind === "auto") autos += 1;
    if (b.kind === "auto" && autos > AUTO_BACKUP_KEEP) removed.push(b);
    else kept.push(b);
  }
  return { list: kept, removed };
}

/** 후보 음원 가운데 지금 문서도 백업도 쓰지 않는 것 (지워도 되는 파일) */
export function unusedAudio(candidates, list, currentUri) {
  const used = new Set([currentUri, ...list.map((b) => b.audioUri)]);
  return [...new Set(candidates)].filter((uri) => uri && !used.has(uri));
}

function relativeTime(at, now) {
  const min = Math.floor((now - at) / 60000);
  if (min < 1) return t("방금");
  if (min < 60) return t("{n}분 전", { n: min });
  const hour = Math.floor(min / 60);
  if (hour < 24) return t("{n}시간 전", { n: hour });
  const day = Math.floor(hour / 24);
  return day < 7 ? t("{n}일 전", { n: day }) : null;
}

/** "3분 전 · 7월 5일 09:04", 7일이 넘으면 날짜만 */
export function formatWhen(at, now = Date.now()) {
  const d = new Date(at);
  const two = (n) => String(n).padStart(2, "0");
  const abs = t("{m}월 {d}일 {time}", { m: d.getMonth() + 1, d: d.getDate(), time: `${two(d.getHours())}:${two(d.getMinutes())}` });
  const rel = relativeTime(at, now);
  return rel ? `${rel} · ${abs}` : abs;
}

/** 목록에 보일 이름: 붙인 이름이 없으면 언제인지 */
export const backupName = ({ label, createdAt }) => (OWN_LABELS.includes(label) ? t(label) : label) || formatWhen(createdAt);
