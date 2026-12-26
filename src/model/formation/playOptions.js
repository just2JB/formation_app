/* 재생 설정: 배속 · 재생 전 카운트 */

import { t } from "../i18n.js";

/** 배속 */
export const RATE_MIN = 0.25;
export const RATE_MAX = 2;
export const RATE_STEP = 0.05;
/** 빠른 선택 버튼 */
export const RATE_PRESETS = [0.5, 0.75, 1, 1.25, 1.5];

/** 배속을 허용 범위 · 0.05 단위로 맞춘다 */
export function clampRate(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  const stepped = Math.round(n / RATE_STEP) * RATE_STEP;
  return Math.round(Math.min(RATE_MAX, Math.max(RATE_MIN, stepped)) * 100) / 100;
}

/** 1 → "1x", 0.85 → "0.85x" */
export function formatRate(value) {
  return `${Number(value.toFixed(2))}x`;
}

/** 재생 전 카운트: 박자(BPM)가 있으면 박 수, 없으면 초.
 * COUNT_5678 은 "5, 6, 7, 8" 하고 바로 시작 (4번 세되 5부터 부른다) */
export const COUNT_5678 = 5678;
export const COUNTDOWN_OPTIONS = [0, 4, 8, COUNT_5678];

/** 카운트 몇 번 세는지 */
export function countInLength(option) {
  return option === COUNT_5678 ? 4 : Math.max(0, Number(option) || 0);
}

/** k 번째(0부터) 카운트에 보여 줄 숫자. 일반은 남은 수(4·3·2·1), 5678 은 5·6·7·8 */
export function countInNumber(option, k) {
  const n = countInLength(option);
  return option === COUNT_5678 ? 5 + k : n - k;
}

/** 설정 칸 · 칩에 쓸 이름. inBeats: 박자로 세는지 (아니면 초) */
export function countInLabel(option, inBeats) {
  if (!option) return t("끔");
  if (option === COUNT_5678) return "5·6·7·8";
  return inBeats ? t("{n}박#수", { n: option }) : t("{n}초", { n: option });
}
