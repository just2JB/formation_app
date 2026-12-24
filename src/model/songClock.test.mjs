import assert from "node:assert/strict";
import { test } from "node:test";
import { createInnerClock, createSongClock } from "./songClock.js";

/** 손으로 돌리는 시각과, 그 시각에 재생기가 말할 위치 */
function rig(position) {
  const s = { now: 1000, asked: 0 };
  const clock = createSongClock(
    () => {
      s.asked += 1;
      return position(s.now);
    },
    () => s.now,
  );
  return { s, clock };
}
const frames = (s, clock, n, rate = 1, step = 1000 / 60) =>
  Array.from({ length: n }, () => {
    s.now += step;
    return clock.read(rate);
  });

test("소리가 흐르기 전에는 제자리에 있고, 흐르기 시작하면 따라간다", () => {
  const { s, clock } = rig((t) => 5000 + Math.max(0, t - 1200));
  const got = frames(s, clock, 30);
  assert.ok(got.slice(0, 11).every((v) => v === 5000));
  assert.ok(Math.abs(got.at(-1) - (5000 + s.now - 1200)) < 1);
});

test("흐르는 동안에는 가끔만 묻는다", () => {
  const { s, clock } = rig((t) => t);
  frames(s, clock, 300); // 5초
  assert.ok(s.asked <= 27, `${s.asked}번 물었다`);
});

test("배속을 바꾸면 그때부터 새 속도로 간다", () => {
  let rate = 1;
  let at = 0;
  let from = 1000;
  const { s, clock } = rig((t) => at + (t - from) * rate);
  frames(s, clock, 60);
  at += (s.now - from) * rate;
  from = s.now;
  rate = 2;
  const before = clock.read(2); // 바꾸는 순간에 한 번 알려 준다
  const got = frames(s, clock, 6, 2);
  assert.ok(Math.abs(got.at(-1) - before - 200) < 2);
});

test("조금 어긋나면 뒤로 가지 않고 천천히 맞춘다", () => {
  // 재생기가 들쭉날쭉하게 답해도 (±15ms)
  let k = 0;
  const { s, clock } = rig((t) => t - 1000 + (k++ % 2 ? 15 : -15));
  const got = frames(s, clock, 600);
  for (let i = 1; i < got.length; i += 1) assert.ok(got[i] >= got[i - 1]);
  assert.ok(Math.abs(got.at(-1) - (s.now - 1000)) < 16);
});

test("많이 어긋나면 바로 옮긴다", () => {
  let shift = 0;
  const { s, clock } = rig((t) => t - 1000 + shift);
  frames(s, clock, 60);
  shift = -500;
  const got = frames(s, clock, 14);
  assert.ok(Math.abs(got.at(-1) - (s.now - 1500)) < 1);
});

test("재생기가 멈추면 같이 멈추고, 다시 흐르면 이어 간다", () => {
  const { s, clock } = rig((t) => (t < 2000 ? t - 1000 : t < 3000 ? 1000 : t - 2000));
  frames(s, clock, 90); // 1500ms
  assert.equal(clock.read(1), 1000);
  frames(s, clock, 60);
  assert.ok(Math.abs(clock.read(1) - (s.now - 2000)) < 1);
});

test("자리를 옮기면 옛 위치를 이어 가지 않는다", () => {
  let base = 0;
  const { s, clock } = rig((t) => base + (t - 1000));
  frames(s, clock, 60);
  base = 20000;
  clock.reset();
  s.now += 16;
  assert.equal(clock.read(1), base + s.now - 1000);
});

test("앱 안 시계: 배속만큼 흐르고, 옮기면 그 자리부터 센다", () => {
  let now = 1000;
  const clock = createInnerClock(() => now);
  clock.set(2000);
  now += 500;
  assert.equal(clock.read(), 2500);
  assert.equal(clock.read(2), 3000);
  clock.nudge(-100);
  assert.equal(clock.read(), 2400);
  clock.set(0);
  now += 40;
  assert.equal(clock.read(), 40);
});

test("앱 안 시계: 다른 앱에 가 있던 동안은 세지 않는다", () => {
  let now = 1000;
  const clock = createInnerClock(() => now);
  clock.set(0);
  for (let i = 0; i < 30; i += 1) {
    now += 100;
    clock.read();
  }
  assert.equal(clock.read(), 3000);
  now += 9000;
  assert.equal(clock.read(), 3000);
  now += 100;
  assert.equal(clock.read(), 3100);
  // 멈춰 두었다가 한참 뒤에 다시 틀 때도 그 자리부터
  now += 60000;
  clock.set(3100);
  now += 16;
  assert.equal(clock.read(), 3116);
});
