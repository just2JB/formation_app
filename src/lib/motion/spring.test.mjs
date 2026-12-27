import assert from "node:assert/strict";
import { test } from "node:test";
import { leap, springAt, springTime, springTiming, springTrack } from "./spring.ts";

const JELLY = { hz: 2.5, over: 0.4 };

test("멈춘 자리에서 출발해 1 에 선다", () => {
  assert.equal(springAt(0, JELLY), 0);
  assert.equal(springAt(-1, JELLY), 0);
  assert.ok(springAt(0.004, JELLY) < 0.01, "처음에는 천천히 움직인다");
  assert.ok(Math.abs(springAt(springTime(JELLY), JELLY) - 1) < 0.01);
});

test("반 번 출렁인 때에 정한 만큼 지나친다", () => {
  const top = springAt(1 / (2 * JELLY.hz), JELLY);
  assert.ok(Math.abs(top - 1.4) < 1e-9);
  // 그보다 더 지나치는 때는 없다
  for (let t = 0; t < 2; t += 0.005) assert.ok(springAt(t, JELLY) <= top + 1e-9);
});

test("덜 지나치게 하면 더 빨리 멈춘다", () => {
  assert.ok(springTime({ hz: 2.5, over: 0.05 }) < springTime(JELLY));
});

test("붙어 있는 동안에는 움직이지 않고, 끝은 꼭 1 이다", () => {
  const { duration, easing } = springTiming(JELLY, 0.1);
  assert.ok(Math.abs(duration - (springTime(JELLY) + 0.1) * 1000) < 1e-9);
  assert.equal(easing(0), 0);
  assert.equal(easing(99 / duration), 0);
  assert.ok(easing(150 / duration) > 0);
  assert.equal(easing(1), 1);
  assert.ok(Math.abs(easing(300 / duration) - springAt(0.2, JELLY)) < 1e-9);
});

test("표로 만들어도 붙어 있다가 떠나서 1 에 선다", () => {
  const { inputRange, at } = springTrack(JELLY, 0.2, 1);
  assert.deepEqual([inputRange[0], inputRange[1], inputRange.at(-1)], [0, 0.2, 1]);
  assert.deepEqual([at[0], at[1], at.at(-1)], [0, 0, 1]);
  inputRange.slice(1, -1).forEach((when, i) => assert.ok(Math.abs(at[i + 1] - springAt(when - 0.2, JELLY)) < 1e-9));
});

test("뛰는 점은 기다렸다가 떠나서 꼭 제자리에 제 모양으로 선다", () => {
  const { inputRange, at, along, across } = leap(6, 0.2, 1);
  assert.deepEqual([inputRange[0], inputRange[1], inputRange.at(-1)], [0, 0.2, 1]);
  for (let i = 1; i < inputRange.length; i += 1) assert.ok(inputRange[i] >= inputRange[i - 1]);
  assert.deepEqual([at[0], at[1], at.at(-1)], [0, 0, 1]);
  assert.deepEqual([along.at(-1), across.at(-1)], [1, 1]);
  assert.ok(Math.abs(at.at(-2) - 1) < 0.01, "끝나기 전에 이미 서 있다");
});

test("가까이 뛰든 멀리 뛰든 지나치는 길이는 같다", () => {
  for (const far of [3, 6, 12]) {
    const past = (Math.max(...leap(far, 0, 1).at) - 1) * far;
    assert.ok(Math.abs(past - 0.55) < 0.06, `${far}: ${past}`);
  }
});

test("멀리 뛸수록 길게 늘어나고, 지나친 자리에서는 찌그러진다", () => {
  const near = leap(1.5, 0, 1);
  const far = leap(8, 0, 1);
  assert.ok(Math.max(...far.along) > Math.max(...near.along));
  assert.ok(Math.max(...far.along) <= 1.5);
  const top = far.at.indexOf(Math.max(...far.at));
  assert.ok(far.along[top] < 1 && far.across[top] > 1);
});

test("움직이지 않는 점은 모양도 그대로다", () => {
  const { along } = leap(0, 0.1, 1);
  assert.ok(along.every((v) => v === 1));
});
