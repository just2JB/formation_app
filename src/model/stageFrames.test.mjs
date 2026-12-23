import assert from "node:assert/strict";
import { test } from "node:test";
import { formationTimes } from "./formationModel.js";
import { createStageFrames, fixedFrames, spotKey, spotOf } from "./stageFrames.js";
import { createTicker } from "./ticker.js";

const doc = {
  formations: [
    { id: "a", holdMs: 4000, positions: { p: { x: 0, y: 0 } } },
    { id: "b", holdMs: 4000, positions: { p: { x: 4, y: 0 } } },
    { id: "c", holdMs: 4000, positions: { p: { x: 4, y: 2 } } },
  ],
};
const times = formationTimes(doc);

test("대형 번호와 이동 여부를 숫자 하나로 담았다가 푼다", () => {
  assert.deepEqual(spotOf(spotKey(doc, 1000, times)), { index: 0, moving: false, fromIndex: null });
  assert.deepEqual(spotOf(spotKey(doc, 4100, times)), { index: 1, moving: true, fromIndex: 0 });
  assert.deepEqual(spotOf(spotKey(doc, 9000, times)), { index: 2, moving: false, fromIndex: null });
});

test("머무는 동안에는 늘 같은 것을 준다", () => {
  const time = createTicker(1000);
  const frames = createStageFrames({ doc, times, time, index: 0, follow: true });
  const first = frames.get();
  assert.equal(first.positions, doc.formations[0].positions);
  time.set(2000);
  assert.equal(frames.get(), first);
});

test("이동 중에는 앞 대형과 지금 대형 사이에 있다", () => {
  const time = createTicker(4400); // 800ms 의 가운데
  const frames = createStageFrames({ doc, times, time, index: 0, follow: false });
  const { positions, passed } = frames.get();
  assert.ok(Math.abs(positions.p.x - 2) < 1e-9);
  assert.equal(passed, 0.5);
});

test("멈춰 있을 때는 고른 대형을, 재생 중에는 재생 위치의 대형을 보여 준다", () => {
  const time = createTicker(1000);
  assert.equal(createStageFrames({ doc, times, time, index: 2, follow: false }).get().positions, doc.formations[2].positions);
  assert.equal(createStageFrames({ doc, times, time, index: 2, follow: true }).get().positions, doc.formations[0].positions);
});

test("옮겨 가는 동안은 떠난 자리에서 새 자리로 간다", () => {
  const time = createTicker(0);
  const progress = createTicker(0);
  const motion = { kind: "jump", from: { p: { x: 10, y: 10 } }, curves: null, progress };
  const frames = createStageFrames({ doc, times, time, index: 1, follow: false, motion });
  let calls = 0;
  const off = frames.subscribe(() => (calls += 1));
  assert.deepEqual(frames.get().positions.p, { x: 10, y: 10 });
  progress.set(1);
  assert.deepEqual(frames.get().positions.p, { x: 4, y: 0 });
  time.set(10);
  assert.equal(calls, 2);
  off();
  progress.set(0.5);
  time.set(20);
  assert.equal(calls, 2);
});

test("미리보기 자리는 움직이지 않는다", () => {
  const positions = { p: { x: 1, y: 1 } };
  const frames = fixedFrames(positions);
  assert.equal(frames.get(), frames.get());
  assert.equal(frames.get().positions, positions);
  frames.subscribe(() => {})();
});
