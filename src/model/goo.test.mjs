/** 젤리 고리 계산 단위 테스트 (Node 기본 테스트 도구). 실행: npm test */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { GOO_BUMP, GOO_ROOM, GOO_START, around, gooEyes, gooPath, gooRider, gooStep, gooTrim, hasTrim, rimAt, rimPoint } from "./goo.js";

const box = { x: 100, y: 200, w: 90, h: 36, r: 18 };
const order = (over = {}) => ({ no: 1, job: 1, wave: 0, kind: "wrap", box, at: 0.1, pull: 0, still: false, ...over });
/** 멎을 때까지 (없으면 null) */
function settle(state, ask, frames = 60 * 8, each) {
  let s = state;
  for (let i = 0; i < frames; i += 1) {
    s = gooStep(s, ask, 1000 / 60);
    each?.(s);
    if (!s.live) return s;
  }
  return null;
}
const numbers = (d) => d.match(/-?\d+(\.\d+)?/g).map(Number);

describe("젤리 고리", () => {
  test("둘레를 한 바퀴 돌면 제자리이고, 점은 모두 테두리 위에 있다", () => {
    const total = around(90, 36, 18);
    assert.deepEqual(rimPoint(0, 90, 36, 18), rimPoint(total, 90, 36, 18));
    for (let d = 0; d < total; d += 3) {
      const [x, y, nx, ny] = rimPoint(d, 90, 36, 18);
      assert.ok(Math.abs(x) <= 45.001 && Math.abs(y) <= 18.001);
      assert.ok(Math.abs(Math.hypot(nx, ny) - 1) < 1e-9);
    }
  });

  test("혹은 말한 변의 말한 자리에 온다", () => {
    const b = { x: 0, y: 0, w: 200, h: 40, r: 10 };
    const total = around(200, 40, 10);
    const [tx, ty] = rimPoint(rimAt(b, "top", 0.75) * total, 200, 40, 10);
    assert.deepEqual([Math.round(tx), Math.round(ty)], [50, -20]);
    const [bx, by] = rimPoint(rimAt(b, "bottom", 0.25) * total, 200, 40, 10);
    assert.deepEqual([Math.round(bx), Math.round(by)], [-50, 20]);
  });

  test("다 감싸면 멎고, 멎은 뒤에는 같은 상태를 준다", () => {
    const done = settle(GOO_START, order());
    assert.ok(done);
    assert.equal(done.wrap, 1);
    assert.equal(Math.round(done.p[6]), GOO_BUMP);
    assert.equal(gooStep(done, order(), 16), done);
  });

  test("다른 요소로 옮기면 고리인 채로 간다", () => {
    const first = settle(GOO_START, order());
    const next = order({ no: 2, job: 2, box: { x: 300, y: 600, w: 300, h: 48, r: 14 }, at: 0.9 });
    const moving = gooStep(first, next, 16);
    assert.ok(moving.on && moving.wrap >= 0.6);
    // 0.1 에서 0.9 로는 뒤로 도는 쪽이 가깝다
    assert.ok(Math.abs(moving.to[5] - -0.1) < 1e-9);
    const done = settle(first, next);
    assert.deepEqual(done.p.slice(0, 4).map(Math.round), [300, 600, 300, 48]);
  });

  test("움직이는 동안에도 그림 칸을 벗어나거나 숫자가 깨지지 않는다", () => {
    const check = (s) => {
      if (!s.on) return;
      const flat = numbers(gooPath(s));
      assert.ok(flat.every(Number.isFinite));
      const far = Math.max(...flat.map(Math.abs));
      assert.ok(far <= Math.max(s.p[2], s.p[3]) / 2 + GOO_ROOM, `${far}`);
      assert.ok(numbers(gooEyes(s)).every(Number.isFinite));
    };
    assert.ok(settle(GOO_START, order({ pull: 34 }), undefined, check));
    assert.ok(settle(GOO_START, order({ box: { x: 0, y: 0, w: 8, h: 8, r: 4 } }), undefined, check));
  });

  test("끌라고 할 때는 늘어났다가 돌아온다", () => {
    let top = 0;
    const done = settle(GOO_START, order({ pull: 34 }), undefined, (s) => {
      if (s.age > 700) top = Math.max(top, s.p[6]);
    });
    assert.ok(top > GOO_BUMP + 15);
    assert.equal(Math.round(done.p[6]), GOO_BUMP);
  });

  test("한 프레임에 감싸기와 물결을 함께 시켜도 둘 다 하고, 물결만 시키면 자리는 그대로다", () => {
    const both = settle(GOO_START, order({ no: 2, wave: 3 }));
    assert.ok(both.on && both.wrap === 1);
    const swayed = gooStep(both, order({ no: 3, wave: 4 }), 16);
    assert.ok(swayed.live && swayed.amp > 4);
    assert.deepEqual(swayed.to, both.to);
  });

  test("풀면 곧 사라지고, 동작 줄이기면 움직이지 않고 바로 다 감싼 모양이다", () => {
    const first = settle(GOO_START, order());
    const gone = settle(first, order({ no: 2, job: 2, kind: "out" }), 30);
    assert.equal(gone.on, false);
    assert.equal(gooPath(gone), "M0 0");
    const still = gooStep(GOO_START, order({ still: true, pull: 34 }), 16);
    assert.deepEqual([still.on, still.live, still.wrap, still.p[0]], [true, false, 1, 100]);
    assert.equal(gooStep(still, order({ no: 2, wave: 1, still: true }), 16).live, false);
  });

  test("테두리 모습마다 움직이는 내내 그림 칸 안에 있고, 덧그리는 선은 있는 것만 그린다", () => {
    for (const look of ["smooth", "wave", "echo", "tape", "stitch", "bulbs"]) {
      const done = settle(GOO_START, order({ pull: 22 }), undefined, (s) => {
        if (!s.on) return;
        for (const flat of [numbers(gooPath(s, look, true)), numbers(gooTrim(s, look)), gooRider(s, look)]) {
          assert.ok(flat.every(Number.isFinite), look);
          assert.ok(Math.max(...flat.map(Math.abs)) <= Math.max(s.p[2], s.p[3]) / 2 + GOO_ROOM, look);
        }
      });
      if (hasTrim(look)) assert.ok(gooTrim(done, look).length > 50, look);
      // 멎은 캐릭터는 제 크기로 윗변 위에 있다
      const [, y, sx, sy] = gooRider(done, look);
      assert.ok(y < -18 && Math.abs(sx - 1) < 0.02 && Math.abs(sy - 1) < 0.02, look);
    }
  });
});
