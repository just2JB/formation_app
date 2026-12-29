/** 손 그림 단위 테스트 (Node 기본 테스트 도구). 실행: npm test */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { HAND, HAND_BOX, handShape } from "./hand.js";

/** 모양이 지나는 점들 */
function trace(d) {
  const at = [0, 0];
  const points = [];
  for (const [, kind, list] of d.matchAll(/([MaclhvZ])([^MaclhvZ]*)/g)) {
    const v = list.trim().split(/ +/).filter(Boolean).map(Number);
    if (kind === "M") at.splice(0, 2, v[0], v[1]);
    else if (kind === "h") at[0] += v[0];
    else if (kind === "v") at[1] += v[0];
    else if (kind !== "Z") {
      at[0] += v.at(-2);
      at[1] += v.at(-1);
    }
    points.push([...at]);
  }
  return points;
}

describe("손 그림", () => {
  test("끝이 처음과 같은 세로줄에 와서 집게손가락이 곧다", () => {
    const points = trace(HAND);
    assert.ok(Math.abs(points.at(-1)[0] - points[0][0]) < 0.01, String(points.at(-1)));
  });
  test("정한 칸 안에 들어간다", () => {
    const { x, y, w, h } = HAND_BOX;
    for (const [px, py] of trace(HAND)) assert.ok(px >= x && px <= x + w && py >= y && py <= y + h, `${px} ${py}`);
  });
  test("작게 그려도 같은 모양이다", () => {
    const half = handShape(0.5);
    const small = trace(`M${half.x} ${half.y}${half.rest}`);
    trace(HAND).forEach(([x, y], i) => assert.ok(Math.hypot(small[i][0] * 2 - x, small[i][1] * 2 - y) < 0.1));
  });
});
