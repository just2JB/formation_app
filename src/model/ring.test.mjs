/** 도우미 테두리 그림 단위 테스트 (Node 기본 테스트 도구). 실행: npm test */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { RING_ROOM, ringLines, riderAt } from "./ring.js";

const LOOKS = ["smooth", "wave", "echo", "tape", "stitch", "bulbs"];
const BOXES = [
  { w: 96, h: 42, r: 21 },
  { w: 44, h: 44, r: 22 },
  { w: 360, h: 300, r: 19 },
];
/** 선이 지나는 점들. 모서리(A)는 끝점만 */
function pointsOf(d) {
  let [x, y] = [0, 0];
  return [...d.matchAll(/([MLHVA])([^MLHVAZ]*)/g)].map(([, kind, rest]) => {
    const n = rest.trim().split(/[ ,]+/).map(Number);
    if (kind === "H") [x] = n;
    else if (kind === "V") [y] = n;
    else [x, y] = n.slice(-2);
    return [x, y];
  });
}

describe("도우미 테두리", () => {
  test("버튼을 가리지 않고, 그림 칸 밖으로 나가지 않는다", () => {
    for (const look of LOOKS) {
      for (const box of BOXES) {
        for (const [i, { d, width }] of ringLines(look, box).entries()) {
          const points = pointsOf(d);
          const wide = Math.max(...points.map(([x]) => Math.abs(x)));
          const tall = Math.max(...points.map(([, y]) => Math.abs(y)));
          assert.ok(wide + width / 2 <= box.w / 2 + RING_ROOM && tall + width / 2 <= box.h / 2 + RING_ROOM, `${look} 밖`);
          // 전구는 선보다 굵어서 버튼과 선 사이로 조금 들어온다
          const into = i ? 1.6 : 0.02;
          assert.ok(wide - width / 2 >= box.w / 2 - into && tall - width / 2 >= box.h / 2 - into, `${look} 안`);
        }
      }
    }
  });

  test("물결은 둘레를 따라 이어지고 끝이 처음과 만난다", () => {
    for (const box of BOXES) {
      const points = pointsOf(ringLines("wave", box)[0].d);
      points.forEach(([x, y], i) => {
        const [nx, ny] = points[(i + 1) % points.length];
        assert.ok(Math.hypot(nx - x, ny - y) < 4.5, `${i}번째에서 끊긴다`);
      });
    }
  });

  test("끊어 긋는 무늬는 둘레에 딱 맞게 되풀이된다", () => {
    for (const look of ["stitch", "bulbs"]) {
      const box = BOXES[0];
      const [line, dashed] = ringLines(look, box);
      const by = line.width;
      const total = 2 * (box.w - 2 * box.r) + 2 * (box.h - 2 * box.r) + 2 * Math.PI * (box.r + by / 2);
      const step = dashed.dash.split(" ").map(Number).reduce((a, b) => a + b);
      assert.ok(Math.abs(total / step - Math.round(total / step)) < 0.01);
    }
  });

  test("캐릭터는 말한 변의 말한 자리에 앉는다", () => {
    const box = { x: 100, y: 200, w: 80, h: 40 };
    const top = riderAt(box, "top", 0.75);
    assert.equal(top.x, 120);
    assert.ok(top.y < 180);
    assert.ok(riderAt(box, "bottom", 0.5).y > 220);
  });
});
