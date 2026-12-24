/* 휜 동선 (3차 베지어)
 * curves[dancerId] = { dx, dy }              → 점 1개: 곡선 가운데 점이 직선 가운데에서 비켜 난 정도
 * curves[dancerId] = { dx, dy, dx2, dy2 }    → 점 2개: 1/3, 2/3 지점이 직선의 1/3, 2/3 지점에서 비켜 난 정도
 */

import { round2 } from "./helpers.js";
import { clampToStage } from "./stageShape.js";
import { easeInOut } from "./timing.js";

/** 이만큼보다 덜 휘면 직선으로 본다 (m) */
export const CURVE_SNAP = 0.08;

const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** 점 2개로 휘었는지 */
export const isTwoPointCurve = (bend) => Boolean(bend) && bend.dx2 != null && bend.dy2 != null;

/** 곡선이 지나가야 할 점들 (저장 좌표). 점 1개면 [가운데], 2개면 [1/3, 2/3] */
export function curveAnchors(a, b, bend) {
  if (isTwoPointCurve(bend)) {
    const s1 = lerp(a, b, 1 / 3);
    const s2 = lerp(a, b, 2 / 3);
    return [
      { x: s1.x + bend.dx, y: s1.y + bend.dy },
      { x: s2.x + bend.dx2, y: s2.y + bend.dy2 },
    ];
  }
  const mid = lerp(a, b, 0.5);
  return [{ x: mid.x + (bend?.dx ?? 0), y: mid.y + (bend?.dy ?? 0) }];
}

/** 동선 a→b 의 3차 베지어 조절점 두 개 */
export function curveControls(a, b, bend) {
  if (isTwoPointCurve(bend)) {
    // B(1/3) = Q1, B(2/3) = Q2 가 되게 푼 값
    const [q1, q2] = curveAnchors(a, b, bend);
    const r1 = { x: 27 * q1.x - 8 * a.x - b.x, y: 27 * q1.y - 8 * a.y - b.y };
    const r2 = { x: 27 * q2.x - a.x - 8 * b.x, y: 27 * q2.y - a.y - 8 * b.y };
    return [
      { x: (2 * r1.x - r2.x) / 18, y: (2 * r1.y - r2.y) / 18 },
      { x: (2 * r2.x - r1.x) / 18, y: (2 * r2.y - r1.y) / 18 },
    ];
  }
  // 2차 베지어(가운데 점 = (a + 2q + b) / 4) 를 3차로 옮긴 것
  const mid = lerp(a, b, 0.5);
  const q = bend ? { x: mid.x + bend.dx * 2, y: mid.y + bend.dy * 2 } : mid;
  return [lerp(a, q, 2 / 3), lerp(b, q, 2 / 3)];
}

/** 3차 베지어 위 t(0~1) 지점 */
export function cubicPoint(a, c1, c2, b, t) {
  const u = 1 - t;
  const w0 = u * u * u;
  const w1 = 3 * u * u * t;
  const w2 = 3 * u * t * t;
  const w3 = t * t * t;
  return {
    x: w0 * a.x + w1 * c1.x + w2 * c2.x + w3 * b.x,
    y: w0 * a.y + w1 * c1.y + w2 * c2.y + w3 * b.y,
  };
}

/** 동선 a→b 위 t 지점 */
export function curvePointAt(a, b, bend, t) {
  const [c1, c2] = curveControls(a, b, bend);
  return cubicPoint(a, c1, c2, b, t);
}

/**
 * 대형 index 로 오는 dancerId 의 동선을 휘게 한다. bend 가 null 이거나 아주 작으면 직선.
 * 곡선이 지나는 점은 무대 안에 있게 맞춘다.
 */
export function setCurve(doc, index, dancerId, bend) {
  const formation = doc.formations[index];
  const prev = doc.formations[index - 1];
  if (!formation || !prev) return doc;
  const a = prev.positions[dancerId];
  const b = formation.positions[dancerId];
  const curves = { ...(formation.curves ?? {}) };
  const two = isTwoPointCurve(bend);
  const small = (dx, dy) => Math.hypot(dx, dy) < CURVE_SNAP;
  // 점 2개는 직선 위에 있어도 남긴다 (곧게는 꾹 누르기로)
  if (!a || !b || !bend || (!two && small(bend.dx, bend.dy))) {
    delete curves[dancerId];
  } else if (two) {
    const s1 = lerp(a, b, 1 / 3);
    const s2 = lerp(a, b, 2 / 3);
    const q1 = clampToStage({ x: s1.x + bend.dx, y: s1.y + bend.dy }, doc.stage);
    const q2 = clampToStage({ x: s2.x + bend.dx2, y: s2.y + bend.dy2 }, doc.stage);
    curves[dancerId] = {
      dx: round2(q1.x - s1.x),
      dy: round2(q1.y - s1.y),
      dx2: round2(q2.x - s2.x),
      dy2: round2(q2.y - s2.y),
    };
  } else {
    const mid = lerp(a, b, 0.5);
    const peak = clampToStage({ x: mid.x + bend.dx, y: mid.y + bend.dy }, doc.stage);
    curves[dancerId] = { dx: round2(peak.x - mid.x), dy: round2(peak.y - mid.y) };
  }
  const formations = [...doc.formations];
  formations[index] = { ...formation, curves };
  return { ...doc, formations };
}

/** 동선(직선 또는 점 1개)을 같은 모양 그대로 점 2개로 나눈다 */
export function splitCurve(doc, index, dancerId) {
  const formation = doc.formations[index];
  const prev = doc.formations[index - 1];
  const bend = formation?.curves?.[dancerId] ?? null;
  if (!prev || isTwoPointCurve(bend)) return doc;
  const a = prev.positions[dancerId];
  const b = formation.positions[dancerId];
  if (!a || !b) return doc;
  const p1 = curvePointAt(a, b, bend, 1 / 3);
  const p2 = curvePointAt(a, b, bend, 2 / 3);
  const s1 = lerp(a, b, 1 / 3);
  const s2 = lerp(a, b, 2 / 3);
  return setCurve(doc, index, dancerId, {
    dx: p1.x - s1.x,
    dy: p1.y - s1.y,
    dx2: p2.x - s2.x,
    dy2: p2.y - s2.y,
  });
}

/** 이동 중인 위치 (부드럽게 가속·감속). curves 가 있으면 휜 길을 따라간다 */
export function interpolatePositions(from, to, progress, curves) {
  const p = easeInOut(progress);
  const result = {};
  for (const [id, b] of Object.entries(to)) {
    const a = from[id];
    if (!a) {
      result[id] = b;
      continue;
    }
    const bend = curves?.[id];
    const point = bend ? curvePointAt(a, b, bend, p) : lerp(a, b, p);
    // 3D 보기: 방향은 짧은 쪽으로 돌고, 높이는 천천히 바뀐다
    const fa = a.facing || 0;
    const fb = b.facing || 0;
    if (fa || fb) {
      const diff = ((((fb - fa) % 360) + 540) % 360) - 180;
      point.facing = (fa + diff * p + 360) % 360;
    }
    if (a.level || b.level) point.level = (a.level || 0) + ((b.level || 0) - (a.level || 0)) * p;
    result[id] = point;
  }
  return result;
}
