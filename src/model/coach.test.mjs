/** 무대 위의 손 단위 테스트 (Node 기본 테스트 도구). 실행: npm test */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { FRAME_MS, MOVE_MS, REACH, TAP_MS, frameHand, moveHand, planFrame, planMove, reached, tapHand } from "./coach.js";
import { DANCER_RADIUS, addDancers, createInitialDoc, stageShape } from "./formationModel.js";

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const inside = ({ x, y }, stage, edge) => {
  const { x0, y0, x1, y1 } = stageShape(stage).bounds;
  return x >= x0 + edge && x <= x1 - edge && y >= y0 + edge && y <= y1 - edge;
};
const start = () => {
  const doc = createInitialDoc("연습", [{}, {}, {}, {}]);
  return { doc, ids: doc.dancers.map(({ id }) => id), positions: doc.formations[0].positions };
};

describe("옮겨 볼 자리", () => {
  test("연습 대형의 1번은 두 칸 앞으로 간다", () => {
    const { doc, ids, positions } = start();
    const to = planMove(positions, [ids[0]], doc.stage);
    assert.deepEqual(to, { [ids[0]]: { x: positions[ids[0]].x, y: positions[ids[0]].y + 2 } });
  });
  test("그 다음 모두를 함께 옮길 때도 무대 안이다", () => {
    const { doc, ids, positions } = start();
    const first = { ...positions, ...planMove(positions, [ids[0]], doc.stage) };
    const five = addDancers({ ...doc, formations: [{ ...doc.formations[0], positions: first }] }, [{ name: "민지" }]).doc;
    const now = five.formations[0].positions;
    const to = planMove(now, Object.keys(now), five.stage);
    for (const [id, spot] of Object.entries(to)) {
      assert.ok(inside(spot, five.stage, 0.5), JSON.stringify(spot));
      assert.ok(gap(spot, now[id]) >= 1);
    }
    assert.equal(new Set(Object.entries(to).map(([id, { x, y }]) => `${x - now[id].x} ${y - now[id].y}`)).size, 1);
  });
  test("다른 사람이 서 있는 쪽은 피한다", () => {
    const stage = { width: 10, depth: 8 };
    const positions = { a: { x: 5, y: 4 }, b: { x: 5, y: 6 }, c: { x: 5, y: 2 } };
    const { a } = planMove(positions, ["a"], stage);
    assert.ok(gap(a, positions.b) > 0.9 && gap(a, positions.c) > 0.9, JSON.stringify(a));
  });
  test("어디로도 갈 곳이 없으면 그나마 나은 쪽이라도 준다", () => {
    const { a } = planMove({ a: { x: 1, y: 1 } }, ["a"], { width: 2, depth: 2 });
    assert.ok(Number.isFinite(a.x) && Number.isFinite(a.y));
  });
  test("가까이 놓으면 온 것이고, 덜 가면 아니다", () => {
    const to = { a: { x: 3, y: 6 } };
    assert.equal(reached({ a: { x: 3, y: 6 - REACH + 0.01 } }, to), true);
    assert.equal(reached({ a: { x: 3, y: 5 } }, to), false);
    assert.equal(reached({}, to), false, "지운 것은 옮긴 것이 아니다");
    assert.equal(reached({ a: { x: 3, y: 6 } }, { ...to, b: { x: 0, y: 0 } }), true, "남은 사람만 본다");
  });
});

describe("감쌀 상자", () => {
  test("모두 들어가고, 누를 자리에 사람이 잡히지 않는다", () => {
    const { doc, positions } = start();
    const { a, b } = planFrame(positions, doc.stage);
    for (const spot of Object.values(positions)) {
      assert.ok(spot.x > a.x && spot.x < b.x && spot.y > a.y && spot.y < b.y);
      assert.ok(gap(spot, a) > DANCER_RADIUS * 2.2);
    }
  });
  test("무대 끝에 선 사람이 있어도 무대 안에서 누른다", () => {
    const stage = { width: 10, depth: 8 };
    const { a, b } = planFrame({ a: { x: 0.2, y: 0.2 }, b: { x: 9.9, y: 7.9 } }, stage);
    assert.ok(inside(a, stage, 0.4) && inside(b, stage, 0.4));
  });
  test("아무도 없으면 없다", () => assert.equal(planFrame({}, { width: 10, depth: 8 }), null));
});

describe("손의 움직임", () => {
  for (const [name, hand, end] of [
    ["옮기기", moveHand, MOVE_MS],
    ["감싸기", frameHand, FRAME_MS],
    ["누르기", tapHand, TAP_MS],
  ]) {
    test(`${name}: 끝과 처음에는 보이지 않아 이어진다`, () => {
      assert.equal(hand(0)[0], 0);
      assert.equal(hand(end)[0], 0);
      assert.equal(hand(end)[1], 0);
      for (let ms = 0; ms <= end; ms += 16) for (const v of hand(ms)) assert.ok(v >= 0 && v <= 1);
    });
  }
  test("누른 채로만 끌고, 다 간 다음에 뗀다", () => {
    for (const [hand, end] of [
      [moveHand, MOVE_MS],
      [frameHand, FRAME_MS],
    ])
      for (let ms = 0; ms <= end; ms += 16) {
        const [, down, gone] = hand(ms);
        if (gone > 0 && gone < 1) assert.equal(down, 1, String(ms));
      }
  });
  test("감쌀 때는 꾹 누르는 표시가 다 찬 다음에 끈다", () => {
    for (let ms = 0; ms <= FRAME_MS; ms += 16) if (frameHand(ms)[2] > 0) assert.equal(frameHand(ms)[3], 1);
  });
});
