import assert from "node:assert/strict";
import { afterEach, beforeEach, it, mock } from "node:test";
import { createAlarm } from "./alarm.js";

beforeEach(() => mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1000 }));
afterEach(() => mock.timers.reset());

it("때가 되면 한 번만 울린다", () => {
  let rings = 0;
  const alarm = createAlarm(() => (rings += 1));
  alarm.set(100);
  assert.equal(alarm.waits(), true);
  mock.timers.tick(99);
  alarm.check();
  assert.equal(rings, 0);
  mock.timers.tick(1);
  alarm.check();
  assert.deepEqual([rings, alarm.waits()], [1, false]);
});

it("타이머가 멈춰 있어도 들여다보면 지난 때를 울리고, 나중에 다시 울리지 않는다", () => {
  let rings = 0;
  const alarm = createAlarm(() => (rings += 1));
  alarm.set(100);
  // 시각만 가고 타이머는 돌지 않는다
  mock.timers.setTime(1099);
  alarm.check();
  assert.equal(rings, 0);
  mock.timers.setTime(1150);
  assert.equal(rings, 0);
  alarm.check();
  assert.equal(rings, 1);
  mock.timers.tick(500);
  assert.equal(rings, 1);
});

it("다시 맞추면 새 때에, 그만두면 울리지 않는다", () => {
  const rings = [];
  const alarm = createAlarm(() => rings.push(Date.now()));
  alarm.set(100);
  alarm.set(300);
  mock.timers.tick(300);
  assert.deepEqual(rings, [1300]);
  alarm.set(100);
  alarm.drop();
  mock.timers.tick(200);
  alarm.check();
  assert.deepEqual(rings, [1300]);
});
