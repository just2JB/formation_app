/* 모델 파일끼리 같이 쓰는 것 */

export function makeId(prefix) {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}

/** 소수 둘째 자리까지 (-0 은 0 으로) */
export const round2 = (n) => Math.round(n * 100) / 100 || 0;

/** min 과 max 사이로 */
export const clampN = (v, min, max) => Math.min(max, Math.max(min, v));
