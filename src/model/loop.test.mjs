import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NO_LOOP, activeLoop, cleanLoop, loopStartPoint, withLoopOn, withLoopPoint } from "./loop.js";

describe("구간 반복", () => {
  it("두 점을 다 찍으면 바로 켜진다", () => {
    const a = withLoopPoint(NO_LOOP, "start", 1000.4);
    assert.deepEqual(a, { start: 1000, end: null, on: false });
    assert.deepEqual(withLoopPoint(a, "end", 4000), { start: 1000, end: 4000, on: true });
  });

  it("꺼 둔 반복은 한쪽 점을 다시 찍어도 꺼져 있다", () => {
    const off = { start: 1000, end: 4000, on: false };
    assert.equal(withLoopPoint(off, "end", 5000).on, false);
  });

  it("너무 가깝거나 뒤바뀌면 반대쪽 점을 지운다", () => {
    const loop = { start: 1000, end: 4000, on: true };
    assert.deepEqual(withLoopPoint(loop, "start", 3800), { start: 3800, end: null, on: false });
    assert.deepEqual(withLoopPoint(loop, "end", 900), { start: null, end: 900, on: false });
    // 맨 앞에 끝을 찍을 수는 없다
    assert.deepEqual(withLoopPoint(NO_LOOP, "end", 100), NO_LOOP);
  });

  it("점이 모자라면 켤 수 없고, 곡이 끝난 뒤에서 시작하면 쓰지 않는다", () => {
    assert.equal(withLoopOn({ start: 1000, end: null, on: false }, true).on, false);
    assert.equal(activeLoop({ start: 9000, end: 12000, on: true }, 8000), null);
    assert.deepEqual(activeLoop({ start: 1000, end: 4000, on: true }, 8000), { start: 1000, end: 4000 });
  });

  it("끝에서 누르면 처음부터, 반복 구간 밖이면 반복 시작부터", () => {
    assert.equal(loopStartPoint(7990, NO_LOOP, 8000), 0);
    assert.equal(loopStartPoint(3000, NO_LOOP, 8000), 3000);
    const loop = { start: 1000, end: 4000, on: true };
    assert.equal(loopStartPoint(2000, loop, 8000), 2000);
    assert.equal(loopStartPoint(5000, loop, 8000), 1000);
    assert.equal(loopStartPoint(0, loop, 8000), 1000);
    // 끝을 막 찍은 자리: 끝 소리가 잠깐 나지 않게 바로 처음부터
    assert.equal(loopStartPoint(loop.end - 0.4, loop, 8000), 1000);
  });

  it("저장해 둔 이상한 값은 버린다", () => {
    assert.deepEqual(cleanLoop(null), NO_LOOP);
    assert.deepEqual(cleanLoop({ start: -5, end: "x", on: true }), NO_LOOP);
    assert.deepEqual(cleanLoop({ start: 4000, end: 1000, on: true }), NO_LOOP);
    assert.deepEqual(cleanLoop({ start: 1000.6, end: 4000, on: true }), { start: 1001, end: 4000, on: true });
  });
});
