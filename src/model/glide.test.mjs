import assert from "node:assert/strict";
import { test } from "node:test";
import { GLIDE_START, createGlideSignals, glideStep } from "./glide.js";

const FRAME = 1000 / 60;

/**
 * 재생을 흉내 낸다. place(ms): 그때의 재생 위치 · busy(ms): JS 가 바빠서 알리지 못하는 때
 * → 프레임마다 보인 위치와 보낸 알림
 */
function play({ ms, place, rate = 1, busy = () => false, endMs = 1e9, frame = FRAME }) {
  const signals = createGlideSignals();
  const sent = [];
  const seen = [];
  let state = GLIDE_START;
  let ticked = null;
  for (let wall = 0; wall <= ms; wall += frame) {
    const at = place(wall);
    if (!busy(wall) && at !== ticked) {
      ticked = at;
      const signal = signals.next(at, rate, wall);
      if (signal) sent.push(signal);
    }
    state = glideStep(state, sent.at(-1), wall ? frame : 0, endMs);
    seen.push({ wall, at: state.at, want: at });
  }
  return { sent, seen };
}
const steps = (seen) => seen.slice(1).map((s, i) => s.at - seen[i].at);

test("프레임마다 고르게 흐르고, 알림은 1초에 열 번쯤만 보낸다", () => {
  const { sent, seen } = play({ ms: 3000, place: (t) => 5000 + t });
  assert.ok(sent.length <= 34, `알림 ${sent.length}번`);
  for (const step of steps(seen.slice(4))) assert.ok(Math.abs(step - FRAME) < 2, `한 프레임에 ${step}`);
  for (const { at, want } of seen.slice(4)) assert.ok(Math.abs(at - want) < 25);
});

test("배속을 따라간다", () => {
  const { seen } = play({ ms: 2000, place: (t) => t * 0.5, rate: 0.5 });
  assert.ok(Math.abs(seen.at(-1).at - seen.at(-1).want) < 15);
  for (const step of steps(seen.slice(4))) assert.ok(Math.abs(step - FRAME / 2) < 2);
});

test("시각이 조금씩 흔들려도 뒤로 가지 않는다", () => {
  const { seen } = play({ ms: 3000, place: (t) => 1000 + t + Math.sin(t / 37) * 12 });
  for (const step of steps(seen)) assert.ok(step >= 0, `뒤로 ${step}`);
});

test("JS 가 잠깐 바빠도 멈추지 않고, 오래 끊기면 기다렸다가 따라잡는다", () => {
  const short = play({ ms: 2000, place: (t) => t, busy: (t) => t > 800 && t < 1000 });
  for (const step of steps(short.seen.slice(4))) assert.ok(step > FRAME / 2, `멈칫 ${step}`);
  const long = play({ ms: 3000, place: (t) => t, busy: (t) => t > 800 && t < 1800 });
  const held = long.seen.filter((s) => s.wall > 1300 && s.wall < 1780);
  assert.ok(held.at(-1).at - held[0].at < 1);
  assert.ok(Math.abs(long.seen.at(-1).at - long.seen.at(-1).want) < 25);
});

test("건너뛴 자리로는 바로 옮기고, 다시 흐를 때까지 기다린다", () => {
  // 1초에 처음으로 돌아가 틀 준비를 하느라 0.4초 서 있다가 다시 흐른다
  const place = (t) => (t < 1000 ? 8000 + t : t < 1400 ? 2000 : 2000 + (t - 1400));
  const { seen } = play({ ms: 2500, place });
  const at = (ms) => seen.find((s) => s.wall >= ms).at;
  assert.ok(Math.abs(at(1020) - 2000) < 1);
  assert.ok(Math.abs(at(1370) - 2000) < 1);
  assert.ok(Math.abs(at(2400) - 3000) < 25);
});

test("끝을 넘어가지 않는다", () => {
  const { seen } = play({ ms: 2000, place: (t) => Math.min(1500, t), endMs: 1500 });
  assert.ok(Math.max(...seen.map((s) => s.at)) <= 1500);
  assert.equal(Math.round(seen.at(-1).at), 1500);
});

test("reset 다음 알림은 건너뛴 자리로 친다", () => {
  const signals = createGlideSignals();
  assert.deepEqual(signals.next(100, 1, 0), { no: 1, turn: 1, at: 100, rate: 0 });
  assert.deepEqual(signals.next(116, 1, 16), { no: 2, turn: 1, at: 116, rate: 1 });
  assert.equal(signals.next(132, 1, 32), null);
  signals.reset();
  assert.deepEqual(signals.next(148, 1, 48), { no: 3, turn: 2, at: 148, rate: 0 });
});

test("그리기 전에 다음 알림이 와도 건너뛴 것을 놓치지 않는다", () => {
  const signals = createGlideSignals();
  let state = glideStep(GLIDE_START, signals.next(8000, 1, 0), 0, 8000);
  assert.equal(state.at, 8000);
  // 끝까지 갔다가 처음부터 다시: 건너뛴 알림(0) 바로 뒤에 다음 알림(16)이 온다
  signals.reset();
  signals.next(0, 1, 5000);
  state = glideStep(state, signals.next(16, 1, 5016), FRAME, 8000);
  assert.equal(state.at, 16);
});
