/** 구간 반복 (A-B): 대형 재생과 플레이어가 같이 쓴다 */

/** 반복 구간의 가장 짧은 길이 */
export const MIN_LOOP_MS = 500;
/** 끝에 이만큼 가까우면 끝에 있는 것으로 본다 */
export const NEAR_END_MS = 50;

/** @typedef {{ start: number | null, end: number | null, on: boolean }} LoopRange */

/** @type {LoopRange} */
export const NO_LOOP = { start: null, end: null, on: false };

/**
 * 켜져 있고 두 점이 다 있으며 곡 안에서 시작하는 반복
 * @param {LoopRange} loop
 * @param {number} endMs
 * @returns {{ start: number, end: number } | null}
 */
export function activeLoop(loop, endMs) {
  return loop.on && loop.start != null && loop.end != null && loop.start < endMs ? { start: loop.start, end: loop.end } : null;
}

/**
 * 한 점을 지금 위치로: 너무 가깝거나 뒤바뀌면 반대쪽 점을 지운다.
 * 두 점이 처음 다 찍히면 바로 반복을 켠다.
 * @param {LoopRange} prev
 * @param {"start" | "end"} which
 * @param {number} atMs
 * @returns {LoopRange}
 */
export function withLoopPoint(prev, which, atMs) {
  const point = Math.round(atMs);
  let { start, end } = prev;
  if (which === "start") {
    start = point;
    if (end != null && end < point + MIN_LOOP_MS) end = null;
  } else {
    end = point;
    if (start != null && start > point - MIN_LOOP_MS) start = null;
    if (end < MIN_LOOP_MS) end = null;
  }
  const ready = start != null && end != null;
  const wasReady = prev.start != null && prev.end != null;
  return { start, end, on: ready && (prev.on || !wasReady) };
}

/**
 * 켜고 끄기. 두 점이 다 있어야 켤 수 있다
 * @param {LoopRange} prev
 * @param {boolean} on
 * @returns {LoopRange}
 */
export function withLoopOn(prev, on) {
  return { ...prev, on: on && prev.start != null && prev.end != null };
}

/**
 * 재생을 누른 자리에서 실제로 시작할 자리: 끝이면 처음, 반복 구간 밖이면 반복 시작
 * @param {number} atMs
 * @param {LoopRange} loop
 * @param {number} endMs
 */
export function loopStartPoint(atMs, loop, endMs) {
  const at = atMs >= endMs - NEAR_END_MS ? 0 : atMs;
  const range = activeLoop(loop, endMs);
  return range && (at < range.start || at >= range.end - NEAR_END_MS) ? range.start : at;
}

/**
 * 저장해 둔 값을 쓸 수 있는 모양으로
 * @param {unknown} raw
 * @returns {LoopRange}
 */
export function cleanLoop(raw) {
  const { start, end, on } = /** @type {Partial<LoopRange>} */ (raw && typeof raw === "object" ? raw : {});
  const point = (n) => (Number.isFinite(n) && n >= 0 ? Math.round(n) : null);
  const a = point(start);
  const b = point(end);
  if (a != null && b != null && b < a + MIN_LOOP_MS) return NO_LOOP;
  return { start: a, end: b, on: on === true && a != null && b != null };
}
