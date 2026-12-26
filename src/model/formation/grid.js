/* 격자 · 칸에 맞추기 · 무대 숫자 */

import { clampN, round2 } from "./helpers.js";
import { k } from "../i18n.js";

/** 그리드 스냅 간격 (m) */
export const SNAP_STEP = 0.5;
/* 격자 한 칸 (m). 선은 무대 가운데(좌우)와 앞 가장자리(앞뒤)에서 시작, 칸에 맞추기는 반 칸씩 */
export const GRID_MIN = 0.3;
export const GRID_MAX = 2;
export const GRID_PRESETS = [
  { label: k("무대 표준"), value: 1 },
  { label: k("발발#격자"), value: 0.5 },
];

/** 격자 한 칸 (m) */
export const gridOf = (stage) => clampN(Number(stage?.grid) || 1, GRID_MIN, GRID_MAX);

/** from~to 사이(양 끝 제외)의 격자선 위치: origin 에서 step 씩 */
export function gridTicks(from, to, origin, step) {
  const out = [];
  for (let k = Math.ceil((from - origin) / step + 1e-6); origin + k * step < to - 1e-6; k += 1) out.push(round2(origin + k * step));
  return out;
}
/** 좌우 격자선 (무대 가운데에서 시작) */
export const gridXs = (stage, from, to) => gridTicks(from, to, stage.width / 2, gridOf(stage));
/** 앞뒤 격자선 (무대 앞 가장자리에서 시작) */
export const gridYs = (stage, from, to) => gridTicks(from, to, stage.depth, gridOf(stage));

/**
 * 무대 숫자 (실제 무대 바닥 숫자처럼): 앞 가장자리에 가운데 0 에서 두 칸마다,
 * 왼쪽 가장자리에 앞에서부터 두 칸마다. label = 칸 수
 */
export function distanceMarks(stage) {
  const g = gridOf(stage);
  const cx = stage.width / 2;
  const xs = [];
  for (let k = 0; k * g <= cx + 1e-6; k += 2) {
    for (const sign of k === 0 ? [1] : [-1, 1]) xs.push({ x: round2(cx + sign * k * g), label: k, key: `${sign}${k}` });
  }
  const ys = [];
  for (let k = 2; k * g <= stage.depth + 1e-6; k += 2) ys.push({ y: round2(stage.depth - k * g), label: k });
  return { xs, ys };
}

/** 칸에 맞추기: 반 칸씩 (격자선과 칸 가운데) */
export function snapPoint(p, stage) {
  const h = gridOf(stage) / 2;
  const cx = stage.width / 2;
  return {
    x: round2(cx + Math.round((p.x - cx) / h) * h),
    y: round2(stage.depth + Math.round((p.y - stage.depth) / h) * h),
  };
}
