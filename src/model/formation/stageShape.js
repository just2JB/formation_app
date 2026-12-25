/* 무대 모양
 * 좌표는 본무대 왼쪽 뒤 모서리가 (0, 0), 관객 쪽이 y 가 큰 쪽.
 *  - front · back · left · right: 무대 아래 공간 — 무대 둘레 바닥 (m, 0 이면 없음). 좌표가 음수일 수 있다
 *  - thrust: 돌출 무대 — 무대 앞 가장자리에서 관객 쪽으로 튀어나온 부분 { width, depth, offset(가운데 기준 좌우 m) }
 * 사람은 본무대 · 무대 아래 공간 · 돌출 무대를 합친 모양 안에만 둘 수 있다.
 */

import { clampN, round2 } from "./helpers.js";

/**
 * 그리기 · 자리 계산용 모양
 *  floor: 무대 아래 공간을 포함한 바닥 사각형 (없으면 null)
 *  bounds: 사람이 갈 수 있는 전체를 감싼 사각형 { x0, y0, x1, y1 }
 */
export function stageShape(stage) {
  const { width, depth } = stage;
  const side = (v) => Math.max(0, Number(v) || 0);
  const front = side(stage.front);
  const back = side(stage.back);
  const left = side(stage.left);
  const right = side(stage.right);
  const t = stage.thrust && stage.thrust.depth > 0 ? stage.thrust : null;
  const thrust = t
    ? (() => {
        const w = Math.min(width, t.width);
        const x = clampN(width / 2 + (t.offset || 0) - w / 2, 0, width - w);
        return { x, width: w, depth: t.depth };
      })()
    : null;
  const floorRect = { x0: 0 - left, y0: 0 - back, x1: width + right, y1: depth + front };
  const hasFloor = front + back + left + right > 0;
  const bounds = { ...floorRect, y1: Math.max(floorRect.y1, depth + (thrust?.depth ?? 0)) };
  return {
    width,
    depth,
    front,
    back,
    left,
    right,
    thrust,
    floor: hasFloor ? floorRect : null,
    bounds,
  };
}

/** 본무대 + 돌출 무대 윤곽 점들 (저장 좌표) */
export function stageOutline(shape) {
  const { width, depth, thrust: t } = shape;
  return t
    ? [
        { x: 0, y: 0 },
        { x: width, y: 0 },
        { x: width, y: depth },
        { x: t.x + t.width, y: depth },
        { x: t.x + t.width, y: depth + t.depth },
        { x: t.x, y: depth + t.depth },
        { x: t.x, y: depth },
        { x: 0, y: depth },
      ]
    : [
        { x: 0, y: 0 },
        { x: width, y: 0 },
        { x: width, y: depth },
        { x: 0, y: depth },
      ];
}

/** 작은 미리보기용: viewBox · 바닥 윤곽 점 문자열 · 무대 아래 사각형 */
export function stageFloor(stage) {
  const shape = stageShape(stage);
  const b = shape.bounds;
  const f = shape.floor;
  return {
    viewBox: `${b.x0} ${b.y0} ${b.x1 - b.x0} ${b.y1 - b.y0}`,
    outline: stageOutline(shape)
      .map((p) => `${p.x},${p.y}`)
      .join(" "),
    front: f ? { x: f.x0, y: f.y0, w: f.x1 - f.x0, h: f.y1 - f.y0 } : null,
  };
}

/** 무대 모양 밖이면 가장 가까운 안쪽으로 */
export function clampToStage(point, stage) {
  const shape = stageShape(stage);
  const b = shape.bounds;
  let x = clampN(point.x, b.x0, b.x1);
  let y = clampN(point.y, b.y0, b.y1);
  // 무대 아래 공간(없으면 본무대) 사각형
  const r = shape.floor ?? { x0: 0, y0: 0, x1: shape.width, y1: shape.depth };
  const t = shape.thrust;
  const inRect = x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
  const inThrust = t && x >= t.x && x <= t.x + t.width && y >= shape.depth && y <= shape.depth + t.depth;
  if (!inRect && !inThrust) {
    // 바닥 사각형 안으로 당기기 vs 돌출 무대 안으로 옮기기 중 가까운 쪽
    let best = { x: clampN(x, r.x0, r.x1), y: clampN(y, r.y0, r.y1) };
    if (t) {
      const c = { x: clampN(x, t.x, t.x + t.width), y: clampN(y, shape.depth, shape.depth + t.depth) };
      if (Math.hypot(c.x - x, c.y - y) < Math.hypot(best.x - x, best.y - y)) best = c;
    }
    x = best.x;
    y = best.y;
  }
  return { x: round2(x), y: round2(y) };
}
