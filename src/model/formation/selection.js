/* 고른 사람들 한꺼번에 바꾸기: 회전 · 맞바꾸기 · 정렬 · 뒤집기 */

import { round2 } from "./helpers.js";
import { setPositions } from "./positions.js";

/** 고른 사람들의 자리와 그 가운데 c. 아무도 없으면 null */
export function selectionPoints(doc, index, ids) {
  const formation = doc.formations[index];
  if (!formation) return null;
  const points = ids.map((id) => [id, formation.positions[id]]).filter(([, p]) => p);
  if (points.length === 0) return null;
  const c = {
    x: points.reduce((sum, [, p]) => sum + p.x, 0) / points.length,
    y: points.reduce((sum, [, p]) => sum + p.y, 0) / points.length,
  };
  return { points, c };
}

/** 고른 사람마다 자리를 fn(자리, 가운데) 로 */
function mapSelection(doc, index, ids, fn) {
  const sel = selectionPoints(doc, index, ids);
  if (!sel) return doc;
  const moves = Object.fromEntries(sel.points.map(([id, p]) => [id, fn(p, sel.c)]));
  return setPositions(doc, index, moves);
}

/**
 * 회전: 대형(자리)은 그대로 두고 댄서가 자리를 따라 돈다.
 * 자리는 가운데를 기준으로 시계 방향 순서. steps = 1 이면 모두 시계 방향 다음 사람 자리로,
 * 1.5 처럼 사이 값이면 두 자리 사이 선 위 (슬라이더 끄는 중).
 */
export function rotateSelection(doc, index, ids, steps) {
  const sel = selectionPoints(doc, index, ids);
  if (!sel || sel.points.length < 2) return doc;
  const { c } = sel;
  // 화면 y 가 아래로 커지므로 atan2 가 커지는 쪽이 시계 방향 (관객 방향 뒤집기는 180° 회전이라 방향 그대로)
  const ring = [...sel.points].sort(
    ([idA, a], [idB, b]) =>
      Math.atan2(a.y - c.y, a.x - c.x) - Math.atan2(b.y - c.y, b.x - c.x) || (idA < idB ? -1 : 1),
  );
  const n = ring.length;
  const spot = (k) => ring[((k % n) + n) % n][1];
  const moves = {};
  ring.forEach(([id], i) => {
    const t = i + steps;
    const k = Math.floor(t);
    const frac = t - k;
    const a = spot(k);
    const b = spot(k + 1);
    moves[id] = { x: a.x + (b.x - a.x) * frac, y: a.y + (b.y - a.y) * frac };
  });
  return setPositions(doc, index, moves);
}

/** 고른 두 사람 자리 맞바꾸기 (둘을 180° 돌린 것과 같다) */
export function swapSelection(doc, index, ids) {
  if (ids.length !== 2) return doc;
  const positions = doc.formations[index]?.positions ?? {};
  const [a, b] = ids;
  if (!positions[a] || !positions[b]) return doc;
  return setPositions(doc, index, { [a]: { ...positions[b] }, [b]: { ...positions[a] } });
}

/**
 * 정렬: row = 가로 한 줄(앞뒤를 평균에), column = 세로 한 줄(좌우를 평균에),
 * spreadX / spreadY = 양 끝은 그대로 두고 가로 / 세로 간격을 똑같이
 */
export function alignSelection(doc, index, ids, mode) {
  const sel = selectionPoints(doc, index, ids);
  if (!sel || sel.points.length < 2) return doc;
  const { points, c } = sel;
  if (mode === "row" || mode === "column") {
    const moves = Object.fromEntries(
      points.map(([id, p]) => [id, mode === "row" ? { x: p.x, y: round2(c.y) } : { x: round2(c.x), y: p.y }]),
    );
    return setPositions(doc, index, moves);
  }
  const axis = mode === "spreadX" ? "x" : "y";
  const other = axis === "x" ? "y" : "x";
  const sorted = [...points].sort((a, b) => a[1][axis] - b[1][axis] || a[1][other] - b[1][other]);
  const lo = sorted[0][1][axis];
  const step = (sorted[sorted.length - 1][1][axis] - lo) / (sorted.length - 1);
  const moves = Object.fromEntries(sorted.map(([id, p], i) => [id, { ...p, [axis]: round2(lo + step * i) }]));
  return setPositions(doc, index, moves);
}

/** 뒤집기: horizontal = 좌우, 아니면 앞뒤 */
export function flipSelection(doc, index, ids, horizontal) {
  return mapSelection(doc, index, ids, (p, c) =>
    horizontal ? { x: 2 * c.x - p.x, y: p.y } : { x: p.x, y: 2 * c.y - p.y },
  );
}
