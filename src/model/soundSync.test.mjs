import assert from "node:assert/strict";
import test from "node:test";
import { SYNC_MAX_MS, cleanSync, createHeardLine, syncMark, syncText } from "./soundSync.js";

/** 시계를 손으로 돌리며 소리를 흘린다: play(ms) 는 16ms 마다 위치를 적는다 */
function stage(rate = 1) {
  let wall = 1000;
  const line = createHeardLine(() => wall);
  let song = 0;
  return {
    line,
    start(at, tag) {
      song = at;
      line.start(at, tag);
    },
    turn(at, tag) {
      song = at;
      line.turn(at, tag);
    },
    rest(ms) {
      wall += ms;
    },
    play(ms) {
      for (let left = ms; left > 0; left -= 16) {
        const step = Math.min(16, left);
        wall += step;
        song += step * rate;
        line.note(song);
      }
    },
    song: () => song,
  };
}
const near = (a, b, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} != ${b}`);

test("쓸 수 있는 값으로 고친다", () => {
  assert.equal(cleanSync(153), 150);
  assert.equal(cleanSync("-47"), -50);
  assert.equal(cleanSync(9999), SYNC_MAX_MS);
  assert.equal(cleanSync(-9999), -SYNC_MAX_MS);
  assert.equal(cleanSync("가"), null);
  assert.ok(Object.is(cleanSync(-2), 0));
});

test("값을 말로", () => {
  assert.equal(syncText(0), "0초");
  assert.equal(syncText(150), "0.15초 빠르게");
  assert.equal(syncText(-50), "0.05초 느리게");
  assert.deepEqual([0, 150, -50].map(syncMark), ["0초", "+0.15초", "−0.05초"]);
});

test("맞출 것이 없으면 재생기가 말한 그대로", () => {
  const s = stage();
  s.start(500);
  assert.equal(s.line.look(0).at, 500);
  s.play(320);
  near(s.line.look(0).at, 820);
  assert.equal(s.line.look(0).on, true);
});

test("늦게 들리면 처음 자리에서 기다렸다가 그만큼 뒤따라간다", () => {
  const s = stage();
  s.start(0);
  s.play(192);
  assert.deepEqual({ ...s.line.look(200) }, { at: 0, on: false, tag: null });
  s.play(320);
  near(s.line.look(200).at, 512 - 200);
  assert.equal(s.line.look(200).on, true);
  // 두 기록 사이도 곧게 이어진다
  near(s.line.look(205).at, 512 - 205);
});

test("배속이면 화면도 배속만큼 뒤에 있다", () => {
  const slow = stage(0.5);
  slow.start(0);
  slow.play(1600);
  near(slow.line.look(200, 0.5).at, 800 - 100);
  const fast = stage(1.5);
  fast.start(0);
  fast.play(1600);
  near(fast.line.look(200, 1.5).at, 2400 - 300);
});

test("틀 준비가 오래 걸리면 화면도 그만큼 더 기다린다", () => {
  const s = stage();
  s.start(3000);
  s.rest(400);
  assert.equal(s.line.look(200).at, 3000);
  assert.equal(s.line.look(200).on, false);
  s.play(160);
  assert.equal(s.line.look(200).at, 3000);
  s.play(160);
  near(s.line.look(200).at, 3000 + 320 - 200);
});

test("반복해서 되돌면 남은 소리를 다 들은 다음에 건너간다", () => {
  const s = stage();
  s.start(1000);
  s.play(1600);
  near(s.song(), 2600);
  s.turn(1000, "다음");
  // 막 되돌았다: 화면은 아직 구간 끝 앞
  near(s.line.look(200).at, 2400);
  assert.equal(s.line.look(200).tag, null);
  assert.equal(s.line.last(), 1000);
  assert.equal(s.line.tag(), "다음");
  s.rest(100);
  near(s.line.look(200).at, 2500);
  assert.equal(s.line.look(200).on, true);
  s.rest(100);
  // 소리가 다시 흐르기를 기다린다
  assert.deepEqual({ ...s.line.look(200) }, { at: 1000, on: false, tag: "다음" });
  s.play(160);
  s.play(160);
  near(s.line.look(200).at, 1000 + 120);
  assert.equal(s.line.look(200).tag, "다음");
});

test("일찍 들리면 흐르기 시작한 뒤부터 앞서 간다", () => {
  const s = stage();
  s.start(500);
  assert.equal(s.line.look(-100).at, 500);
  s.play(160);
  near(s.line.look(-100).at, 660 + 100);
  near(s.line.look(-100, 0.5).at, 660 + 50);
  // 건너뛴 자리에서는 다시 흐를 때까지 기다린다
  s.turn(0);
  assert.equal(s.line.look(-100).at, 0);
});

test("드물게 알려 오는 재생기는 언제부터 흘렀는지도 같이 적는다", () => {
  let wall = 1000;
  const line = createHeardLine(() => wall);
  line.start(5000);
  wall += 170;
  // 70ms 전에 5000 에서 흐르기 시작했다
  line.note(5000, 70);
  line.note(5070);
  wall += 100;
  line.note(5170);
  near(line.look(200).at, 5000);
  assert.equal(line.look(200).on, false);
  near(line.look(150).at, 5020);
  assert.equal(line.look(150).on, true);
  // 틀기 전으로는 거슬러 가지 않는다
  line.start(0);
  line.note(0, 9999);
  assert.equal(line.look(1).on, false);
});

test("재생 중에 값을 바꾸면 화면만 옮겨진다", () => {
  const s = stage();
  s.start(0);
  s.play(3200);
  near(s.line.look(0).at, 3200);
  near(s.line.look(SYNC_MAX_MS).at, 3200 - SYNC_MAX_MS);
  near(s.line.look(120).at, 3080);
});

test("사용자가 옮기면 앞의 기록은 버린다", () => {
  const s = stage();
  s.start(0, "카운트");
  s.play(800);
  s.start(5000);
  assert.deepEqual({ ...s.line.look(300) }, { at: 5000, on: false, tag: null });
  assert.deepEqual({ ...s.line.look(0) }, { at: 5000, on: false, tag: null });
});

test("다른 앱에 다녀와 기록이 끊겼으면 그 자리에 있는다", () => {
  const s = stage();
  s.start(0);
  s.play(3200);
  // 잠깐 늦는 것은 흐른 것으로 본다
  s.rest(200);
  near(s.line.look(0).at, 3400);
  s.rest(9000);
  near(s.line.look(0).at, 3200);
  // 돌아와 다시 흐르면 이어 간다
  s.play(160);
  near(s.line.look(0).at, 3360);
});
