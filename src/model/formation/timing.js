/* 시간 (타임라인)
 * 대형은 빈틈 없이 이어진다: 대형 i 는 start_i 부터 holdMs 동안.
 *   start_0 = 0,  start_i = start_{i-1} + hold_{i-1}
 * 대형이 바뀌는 순간부터 짧게(최대 MOVE_MS, 대형 길이의 절반까지) 앞 대형 → 이 대형으로
 * 스윽 움직이고(arrive 에 도착), 나머지 시간은 그 자리에 머문다.
 * (저장된 transitionMs 는 더 이상 쓰지 않는다)
 */

export const MIN_HOLD_MS = 250;
export const MAX_HOLD_MS = 10 * 60 * 1000;
export const MOVE_MS = 800;

const holdOf = (f) => Math.max(0, Number(f?.holdMs) || 0);

/** 대형마다 { start, end, arrive(자리에 다 도착한 때) } */
export function formationTimes(doc) {
  const times = [];
  let cursor = 0;
  doc.formations.forEach((formation, i) => {
    const start = cursor;
    const end = start + holdOf(formation);
    const arrive = i === 0 ? start : start + Math.min(MOVE_MS, (end - start) / 2);
    times.push({ start, end, arrive });
    cursor = end;
  });
  return times;
}

export function totalDurationMs(doc) {
  const times = formationTimes(doc);
  return times.length ? times[times.length - 1].end : 0;
}

export const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);

/**
 * 시간 t 에 무대가 어떤 모습인지.
 * @returns {{ index: number, moving: boolean, fromIndex: number|null, progress: number }}
 *   moving 이면 fromIndex → index 로 progress(0~1) 만큼 이동 중
 */
export function stateAt(doc, t, times = formationTimes(doc)) {
  const last = times.length - 1;
  for (let i = 0; i <= last; i += 1) {
    const { start, end, arrive } = times[i];
    if (t >= end && i !== last) continue;
    if (i > 0 && t < arrive) {
      const span = arrive - start;
      const progress = span > 0 ? Math.min(1, Math.max(0, (t - start) / span)) : 1;
      return { index: i, moving: true, fromIndex: i - 1, progress };
    }
    return { index: i, moving: false, fromIndex: null, progress: 1 };
  }
  return { index: 0, moving: false, fromIndex: null, progress: 1 };
}

export function setFormationTiming(doc, index, patch) {
  return {
    ...doc,
    formations: doc.formations.map((f, i) => {
      if (i !== index) return f;
      const next = { ...f };
      if (patch.holdMs != null) {
        next.holdMs = Math.round(Math.min(MAX_HOLD_MS, Math.max(MIN_HOLD_MS, patch.holdMs)));
      }
      return next;
    }),
  };
}

export function formatTime(ms) {
  const total = Math.max(0, ms) / 1000;
  const min = Math.floor(total / 60);
  const sec = total - min * 60;
  return `${min}:${sec.toFixed(1).padStart(4, "0")}`;
}
