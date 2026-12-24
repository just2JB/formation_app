import { setPositions, snapPoint, stageShape } from "./formationModel.js";

/** 여러 사람을 같은 만큼 옮기기. 벗어난 사람은 setPositions 가 각자 가장 가까운 바닥으로 넣는다 */

/** @param {number} dx @param {number} dy */
function shift(doc, index, ids, dx, dy) {
  const { positions } = doc.formations[index];
  const moves = {};
  for (const id of ids) {
    const p = positions[id];
    if (p) moves[id] = { x: p.x + dx, y: p.y + dy };
  }
  return setPositions(doc, index, moves);
}

/** (dx, dy) 를 무리 전체가 무대 밖으로 나가지 않는 만큼으로 줄인다 (끝에 겹쳐 뭉치지 않게) */
function keepInside(points, { x0, x1, y0, y1 }, dx, dy) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  return {
    dx: Math.min(x1 - Math.max(...xs), Math.max(x0 - Math.min(...xs), dx)),
    dy: Math.min(y1 - Math.max(...ys), Math.max(y0 - Math.min(...ys), dy)),
  };
}

/**
 * 끌어 옮기기. snap 이면 잡은 사람(grabbedId)을 칸에 맞추고, 그 이동량을 모두에게 준다.
 * doc: 끌기 시작 전 문서 · (dx, dy): 시작한 자리에서 끈 만큼
 * @param {{ grabbedId: string, dx: number, dy: number, snap: boolean }} drag
 */
export function dragDancers(doc, index, ids, { grabbedId, dx, dy, snap }) {
  const { positions } = doc.formations[index];
  const points = ids.map((id) => positions[id]).filter(Boolean);
  if (points.length === 0) return doc;
  let by = { dx, dy };
  const grabbed = positions[grabbedId];
  if (snap && grabbed) {
    const p = snapPoint({ x: grabbed.x + dx, y: grabbed.y + dy }, doc.stage);
    by = { dx: p.x - grabbed.x, dy: p.y - grabbed.y };
  }
  by = keepInside(points, stageShape(doc.stage).bounds, by.dx, by.dy);
  return shift(doc, index, ids, by.dx, by.dy);
}

/** 화살표로 조금씩 옮기기 */
export const nudgeDancers = shift;
