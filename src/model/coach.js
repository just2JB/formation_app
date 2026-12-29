/**
 * 무대 위에서 손을 그려 보이며 가르치는 것: 누구를 어디까지 끌지(move), 어디서 어디까지 감쌀지(frame).
 * 자리는 저장 좌표(m), 때는 ms. 때를 받는 함수는 화면을 그리는 쪽이 프레임마다 부른다.
 *
 * @typedef {{ x: number, y: number }} XY
 * @typedef {Record<string, XY>} Places
 */
import { stageShape } from "./formation/stageShape.js";

/** 점선 자리에 이만큼 가까우면 다 온 것이다 */
export const REACH = 0.6;
/** 옮긴 자리가 무대 끝 · 다른 사람과 떨어질 거리 */
const EDGE = 0.5;
const CLEAR = 0.95;
/** 옮겨 볼 쪽. 앞의 것부터 */
const WAYS = [2, 1.5, 1].flatMap((far) => [
  [0, far],
  [0, -far],
  [far, 0],
  [-far, 0],
]);
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * 이 사람들을 옮겨 볼 자리. 무대 안이고 다른 사람과 겹치지 않는 쪽으로 다 함께 간다
 * @param {Places} positions @param {string[]} ids @param {object} stage @returns {Places}
 */
export function planMove(positions, ids, stage) {
  const { x0, y0, x1, y1 } = stageShape(stage).bounds;
  const moving = ids.filter((id) => positions[id]);
  const rest = Object.keys(positions).filter((id) => !ids.includes(id));
  let best = { room: -Infinity, way: WAYS[0] };
  for (const way of WAYS) {
    let room = CLEAR;
    for (const id of moving) {
      const to = { x: positions[id].x + way[0], y: positions[id].y + way[1] };
      // 무대 밖으로 나가는 쪽은 겹치는 쪽보다 나쁘다
      const inside = Math.min(to.x - x0, x1 - to.x, to.y - y0, y1 - to.y);
      if (inside < EDGE) room = Math.min(room, inside - EDGE);
      for (const other of rest) room = Math.min(room, far(to, positions[other]));
    }
    if (room > best.room) best = { room, way };
  }
  const [dx, dy] = best.way;
  return Object.fromEntries(moving.map((id) => [id, { x: positions[id].x + dx, y: positions[id].y + dy }]));
}

/** 모두 제 점선 자리에 왔는지. 그 사이 지워진 사람은 빼고 본다 @param {Places} positions @param {Places} to */
export function reached(positions, to) {
  const here = Object.keys(to).filter((id) => positions[id]);
  return here.length > 0 && here.every((id) => far(positions[id], to[id]) <= REACH);
}

/** 상자의 꼭짓점과 가장 가까운 사람 사이. 누르는 자리에 사람이 잡히지 않게 */
const MARGIN = 0.75;
/** 거리 눈금 숫자를 누르지 않게 무대 끝에서 떨어진다 */
const INSET = 0.4;

/**
 * 모두를 감싸는 상자의 두 꼭짓점: 꾹 누를 자리와 손을 뗄 자리
 * @param {Places} positions @param {object} stage @returns {{ a: XY, b: XY } | null}
 */
export function planFrame(positions, stage) {
  const { x0, y0, x1, y1 } = stageShape(stage).bounds;
  const all = Object.values(positions);
  if (all.length === 0) return null;
  const xs = all.map(({ x }) => x);
  const ys = all.map(({ y }) => y);
  return {
    a: { x: Math.max(x0 + INSET, Math.min(...xs) - MARGIN), y: Math.max(y0 + INSET, Math.min(...ys) - MARGIN) },
    b: { x: Math.min(x1 - INSET, Math.max(...xs) + MARGIN), y: Math.min(y1 - INSET, Math.max(...ys) + MARGIN) },
  };
}

/* ───────── 손의 움직임: [나타난 정도, 눌린 정도, 간 만큼, 꾹 누른 정도] (모두 0 ~ 1) ───────── */

/** @param {number} ms @param {number} from @param {number} to */
function part(ms, from, to) {
  "worklet";
  const p = Math.min(1, Math.max(0, (ms - from) / (to - from)));
  return p * p * (3 - 2 * p);
}

export const MOVE_MS = 3200;
/** 사람을 눌러 점선 자리까지 끌고 가서 뗀다 @param {number} ms */
export function moveHand(ms) {
  "worklet";
  return [part(ms, 100, 350) * (1 - part(ms, 2650, 2900)), part(ms, 500, 640) * (1 - part(ms, 2250, 2400)), part(ms, 800, 1950), 0];
}

export const FRAME_MS = 4200;
/** 빈 곳을 꾹 눌러 둥근 표시가 다 찬 다음 반대쪽 끝까지 끌고 가서 뗀다 @param {number} ms */
export function frameHand(ms) {
  "worklet";
  return [part(ms, 100, 350) * (1 - part(ms, 3600, 3850)), part(ms, 500, 640) * (1 - part(ms, 3150, 3300)), part(ms, 1400, 2800), part(ms, 640, 1250)];
}

export const TAP_MS = 1900;
/** 버튼을 한 번 누른다 @param {number} ms */
export function tapHand(ms) {
  "worklet";
  return [part(ms, 100, 350) * (1 - part(ms, 1450, 1700)), part(ms, 600, 740) * (1 - part(ms, 900, 1040)), part(ms, 250, 600), part(ms, 740, 1250)];
}
