import assert from "node:assert/strict";
import { test } from "node:test";
import { springAt, springTime, springTiming } from "./spring.ts";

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
