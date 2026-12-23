import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { NO_LOOP } from "./loop.js";
import { createMediaEngine } from "./mediaEngine.js";

/** 시험용 재생기: 시킨 일을 적어 두고, 소식은 시험이 직접 보낸다 */
function fakePlayer({ duration = 10 } = {}) {
  const listeners = {};
  return {
    status: "loading",
    playing: false,
    duration,
    currentTime: 0,
    calls: [],
    addListener(name, fn) {
      (listeners[name] ??= new Set()).add(fn);
      return { remove: () => listeners[name].delete(fn) };
    },
    emit(name, event = {}) {
      if (event.status) this.status = event.status;
      [...(listeners[name] ?? [])].forEach((fn) => fn(event));
    },
    count: () => Object.values(listeners).reduce((n, set) => n + set.size, 0),
    play() {
      this.playing = true;
      this.calls.push("play");
    },
    pause() {
      this.playing = false;
      this.calls.push("pause");
    },
  };
}

const START = { video: true, atMs: 0, durationMs: 0, rate: 1, loop: NO_LOOP, repeat: false, pausesItself: false };

function open(start = {}, about = {}) {
  const player = fakePlayer(about);
  const engine = createMediaEngine(player, { ...START, ...start });
  const detach = engine.attach();
  player.emit("statusChange", { status: "readyToPlay" });
  return { player, engine, detach, at: (ms) => player.emit("timeUpdate", { currentTime: ms / 1000 }) };
}

beforeEach(() => mock.timers.enable({ apis: ["setTimeout", "Date"] }));
afterEach(() => mock.timers.reset());

describe("영상 · 음원 재생", () => {
  it("열리면 두고 간 자리에서 저장한 배속으로 바로 튼다", () => {
    const { player, engine } = open({ atMs: 4000, rate: 0.5 });
    assert.equal(player.currentTime, 4);
    assert.equal(player.playbackRate, 0.5);
    assert.equal(player.preservesPitch, true);
    assert.equal(player.playing, true);
    assert.deepEqual([engine.getState().status, engine.getState().playing, engine.getState().durationMs], ["ready", true, 10000]);
    // 다시 준비됐다는 소식(옮긴 뒤)에는 저절로 틀지 않는다
    engine.pause();
    player.emit("statusChange", { status: "readyToPlay" });
    assert.equal(player.playing, false);
  });

  it("위치 소식은 상태를 바꾸지 않고 ticker 로만 간다", () => {
    const { engine, at } = open();
    let renders = 0;
    let ticks = 0;
    engine.subscribe(() => (renders += 1));
    engine.ticker.subscribe(() => (ticks += 1));
    at(100);
    at(200);
    at(200);
    assert.equal(engine.ticker.get(), 200);
    assert.deepEqual([renders, ticks], [0, 2]);
  });

  it("전체 길이를 늦게 알게 되는 파일도 길이를 맞춘다", () => {
    const { player, engine, at } = open({}, { duration: 3 });
    assert.equal(engine.getState().durationMs, 3000);
    player.duration = 24;
    at(1000);
    assert.equal(engine.getState().durationMs, 24000);
    engine.seek(15000);
    assert.equal(player.currentTime, 15);
  });

  it("옮긴 뒤에 늦게 온 옛 위치는 버리고, 새 자리가 오면 이어 간다", () => {
    const { engine, at } = open();
    at(1000);
    engine.seek(8000);
    at(1100);
    assert.equal(engine.ticker.get(), 8000);
    at(8050);
    at(8150);
    assert.equal(engine.ticker.get(), 8150);
    // 끝내 소식이 어긋나면 재생기를 믿는다
    engine.seek(2000);
    mock.timers.tick(900);
    at(5000);
    assert.equal(engine.ticker.get(), 5000);
  });

  it("맨 앞과 맨 끝을 넘어 옮기지 않고, 끝에서 누르면 처음부터 튼다", () => {
    const { player, engine } = open();
    engine.seekBy(-5000);
    assert.equal(engine.ticker.get(), 0);
    engine.seek(99000);
    assert.equal(player.currentTime, 10);
    engine.pause();
    engine.toggle();
    assert.equal(player.currentTime, 0);
    assert.equal(player.playing, true);
  });

  it("구간 반복은 끝나는 때에 맞춰 돌아가고, 배속을 반영한다", () => {
    const { player, engine, at } = open({ rate: 0.5, loop: { start: 2000, end: 4000, on: true } });
    // 구간 밖에서 열렸으니 구간 처음부터
    assert.equal(player.currentTime, 2);
    at(2050);
    at(3950);
    // 0.5배속이면 50ms 가 100ms 걸린다
    mock.timers.tick(99);
    assert.equal(engine.ticker.get(), 3950);
    mock.timers.tick(1);
    assert.equal(engine.ticker.get(), 2000);
    assert.equal(player.currentTime, 2);
  });

  it("늦게 온 소식으로 구간 끝을 지나쳤으면 바로 돌아간다", () => {
    const { engine, at } = open({ loop: { start: 2000, end: 4000, on: true } });
    at(2050);
    at(4300);
    assert.equal(engine.ticker.get(), 2000);
  });

  it("멈춰 있을 때는 구간 끝에서 되돌리지 않는다", () => {
    const { engine, at } = open({ loop: { start: 2000, end: 4000, on: true } });
    engine.pause();
    engine.seek(6000);
    at(6000);
    assert.equal(engine.ticker.get(), 6000);
  });

  it("전체 반복은 재생기가 하고, 구간 반복이 켜지면 쉰다", () => {
    const { player, engine, at } = open({ repeat: true });
    assert.equal(player.loop, true);
    engine.setLoopPoint("start");
    at(3000);
    engine.setLoopPoint("end");
    assert.deepEqual(engine.getState().loop, { start: 0, end: 3000, on: true });
    assert.equal(player.loop, false);
    engine.clearLoop();
    assert.equal(player.loop, true);
    engine.setRepeat(false);
    assert.equal(player.loop, false);
  });

  it("다 끝나면 멈춘 채로 끝에 둔다. 전체 반복이면 계속 튼다", () => {
    const one = open();
    one.at(9900);
    one.player.emit("playToEnd");
    assert.deepEqual([one.engine.ticker.get(), one.engine.getState().playing], [10000, false]);
    const again = open({ repeat: true });
    again.player.emit("playToEnd");
    assert.equal(again.engine.getState().playing, true);
  });

  it("막대를 끄는 동안 소식을 듣지 않고, 놓으면 그 자리에서 이어 튼다", () => {
    const { player, engine, at } = open();
    at(1000);
    mock.timers.tick(1000);
    engine.scrubStart();
    assert.equal(player.playing, false);
    engine.scrubTo(5000);
    assert.equal(player.currentTime, 5);
    // 너무 자주 옮기지 않는다
    engine.scrubTo(5200);
    assert.equal(player.currentTime, 5);
    at(1100);
    assert.equal(engine.ticker.get(), 5200);
    engine.scrubEnd(6000);
    assert.equal(player.currentTime, 6);
    assert.equal(player.playing, true);
    assert.equal(engine.getState().playing, true);
    assert.deepEqual(player.scrubbingModeOptions, { scrubbingModeEnabled: false });
  });

  it("음원은 끄는 동안 계속 들리고, 놓을 때 한 번만 옮긴다", () => {
    const { player, engine } = open({ video: false });
    mock.timers.tick(1000);
    engine.scrubStart();
    engine.scrubTo(5000);
    assert.equal(player.playing, true);
    assert.equal(player.currentTime, 0);
    engine.scrubEnd(5000);
    assert.equal(player.currentTime, 5);
    assert.equal(player.scrubbingModeOptions, undefined);
  });

  it("위치를 옮기느라 잠깐 멈춘 것은 멈춤으로 보지 않는다", () => {
    const { player, engine } = open();
    player.playing = false;
    player.emit("playingChange", { isPlaying: false });
    mock.timers.tick(100);
    player.playing = true;
    player.emit("playingChange", { isPlaying: true });
    mock.timers.tick(1000);
    assert.equal(engine.getState().playing, true);
    // 전화가 와서 멈춘 것은 멈춤이다
    player.playing = false;
    player.emit("playingChange", { isPlaying: false });
    mock.timers.tick(1000);
    assert.equal(engine.getState().playing, false);
  });

  it("열 수 없는 파일은 오류로 알리고, 그만 들으면 아무것도 남기지 않는다", () => {
    const { player, engine, detach } = open();
    player.emit("statusChange", { status: "error" });
    assert.deepEqual([engine.getState().status, engine.getState().playing], ["error", false]);
    detach();
    assert.equal(player.count(), 0);
  });
});
