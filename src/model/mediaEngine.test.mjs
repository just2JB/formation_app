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

const START = { video: true, atMs: 0, durationMs: 0, rate: 1, loop: NO_LOOP, repeat: false, playing: false, pausesItself: false };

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

  it("다른 앱에 다녀오면 보던 자리에서 이어 튼다", () => {
    const { player, engine, at } = open();
    at(3000);
    // 재생기가 먼저 스스로 멈추고, 멈췄다는 소식은 돌아온 뒤에야 처리된다
    player.playing = false;
    player.emit("playingChange", { isPlaying: false });
    engine.pause();
    player.play = () => player.calls.push("play");
    engine.play();
    mock.timers.tick(1000);
    assert.deepEqual([engine.getState().playing, engine.ticker.get(), player.calls.at(-1)], [true, 3000, "play"]);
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

  it("끝난 뒤에 전체 길이보다 뒤를 알려 와도 끝을 넘어 보이지 않는다", () => {
    const { player, engine, at } = open({}, { duration: 13.991 });
    at(13900);
    player.emit("playToEnd");
    at(14000);
    assert.equal(engine.ticker.get(), 13991);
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

/** 소리를 따로 내는 재생기까지 둔 영상 */
function openApart(start = {}, sync = 200) {
  const picture = fakePlayer();
  const sound = fakePlayer();
  const engine = createMediaEngine(picture, { ...START, ...start });
  engine.setSync(sync);
  engine.attach(sound);
  sound.emit("statusChange", { status: "readyToPlay" });
  return { picture, sound, engine, ...runner(engine, sound) };
}

/** 소리를 100ms 마다 흘려보낸다. 보이던 자리를 돌려준다 */
function runner(engine, sound) {
  const run = (from, to) => {
    const seen = [];
    for (let ms = from; ms <= to; ms += 100) {
      mock.timers.tick(100);
      sound.emit("timeUpdate", { currentTime: ms / 1000 });
      seen.push(engine.ticker.get());
    }
    return seen;
  };
  return { run };
}

describe("소리 싱크", () => {
  it("음원은 들리는 자리를 보인다: 늦게 들리면 그만큼 뒤에서 따라간다", () => {
    const { engine, player } = open({ video: false });
    engine.setSync(200);
    const { run } = runner(engine, player);
    assert.deepEqual(run(100, 600), [0, 0, 100, 200, 300, 400]);
    // 일찍 들리면 앞서 간다
    engine.setSync(-100);
    assert.deepEqual(run(700, 800), [800, 900]);
  });

  it("멈추면 소리를 들리던 자리로 되돌려 두고, 그 자리에서 이어 튼다", () => {
    const { engine, player } = open({ video: false });
    engine.setSync(200);
    const { run } = runner(engine, player);
    run(100, 1000);
    engine.pause();
    assert.equal(engine.ticker.get(), 800);
    assert.equal(player.currentTime, 0.8);
    // 멈춘 뒤에 늦게 온 소식으로 움직이지 않는다
    player.emit("timeUpdate", { currentTime: 1 });
    assert.equal(engine.ticker.get(), 800);
    engine.toggle();
    assert.equal(player.playing, true);
    assert.deepEqual(run(900, 1100), [800, 800, 900]);
  });

  it("그림과 소리를 한 재생기가 내는 영상은 옮기지 않는다", () => {
    const { engine, at } = open();
    engine.setSync(200);
    at(100);
    at(300);
    assert.equal(engine.ticker.get(), 300);
  });

  it("소리를 따로 내면 그림은 시계를 보고 따라온다", () => {
    const { engine, picture, sound, run } = openApart({ atMs: 1000 });
    assert.equal(sound.currentTime, 1);
    assert.deepEqual(picture.calls, []);
    assert.deepEqual([engine.clock.running(), engine.clock.now()], [false, 1000]);
    // 소리가 나기 시작해도 들리기 전에는 그림을 세워 둔다
    run(1100, 1100);
    assert.deepEqual([engine.clock.running(), engine.clock.now()], [false, 1000]);
    run(1200, 1500);
    assert.deepEqual([engine.clock.running(), engine.clock.now()], [true, 1300]);
    // 소식이 오는 사이에도 고르게 간다
    mock.timers.tick(50);
    assert.equal(engine.clock.now(), 1350);
  });

  it("반복 구간의 끝에서 소리가 먼저 돌아가고, 화면은 끝까지 들은 다음에 돌아간다", () => {
    const { engine, sound, run } = openApart({ atMs: 2000, loop: { start: 2000, end: 3000, on: true } });
    run(2100, 2900);
    mock.timers.tick(100);
    assert.equal(sound.currentTime, 2);
    assert.equal(engine.clock.now(), 2800);
    mock.timers.tick(100);
    assert.equal(engine.clock.now(), 2900);
    mock.timers.tick(100);
    assert.deepEqual([engine.clock.running(), engine.clock.now()], [false, 2000]);
  });

  it("다 끝나면 화면은 마지막 소리가 들릴 때까지 더 간다", () => {
    const { engine, sound, run } = openApart({ atMs: 9000 });
    run(9100, 9900);
    mock.timers.tick(100);
    sound.playing = false;
    sound.emit("playToEnd");
    sound.emit("playingChange", { isPlaying: false });
    assert.equal(engine.getState().playing, true);
    mock.timers.tick(100);
    assert.equal(engine.clock.now(), 9900);
    mock.timers.tick(100);
    assert.deepEqual([engine.getState().playing, engine.ticker.get()], [false, 10000]);
  });

  it("전체 반복으로 처음으로 돌아가도 화면은 끝까지 간 다음에 넘어간다", () => {
    const { engine, run } = openApart({ atMs: 9000, repeat: true });
    run(9100, 9900);
    assert.deepEqual(run(50, 350), [9800, 9900, 50, 150]);
    assert.equal(engine.getState().playing, true);
  });

  it("막대를 끄는 동안 그림만 따라오고, 소리는 놓을 때 옮긴다", () => {
    const { engine, picture, sound, run } = openApart();
    run(100, 1000);
    engine.scrubStart();
    assert.equal(sound.playing, false);
    assert.deepEqual(picture.scrubbingModeOptions, { scrubbingModeEnabled: true });
    const before = sound.currentTime;
    engine.scrubTo(5000);
    assert.deepEqual([engine.clock.running(), engine.clock.now()], [false, 5000]);
    assert.equal(sound.currentTime, before);
    engine.scrubEnd(6000);
    assert.deepEqual([sound.currentTime, sound.playing], [6, true]);
    assert.deepEqual(picture.scrubbingModeOptions, { scrubbingModeEnabled: false });
  });

  it("보던 중에 소리를 다른 재생기로 넘기면 하던 자리에서 이어 튼다", () => {
    const picture = fakePlayer();
    const engine = createMediaEngine(picture, { ...START, rate: 0.75 });
    const detach = engine.attach();
    picture.emit("statusChange", { status: "readyToPlay" });
    picture.emit("timeUpdate", { currentTime: 3 });
    detach();
    const sound = fakePlayer();
    sound.status = "readyToPlay";
    engine.attach(sound);
    assert.deepEqual([sound.currentTime, sound.playing, sound.playbackRate, engine.getState().status], [3, true, 0.75, "ready"]);
    // 멈춰 둔 채로 넘기면 멈춘 채로 둔다
    engine.pause();
    const other = fakePlayer();
    other.status = "readyToPlay";
    engine.attach(other);
    assert.deepEqual([other.currentTime, other.playing], [3, false]);
  });
});

/**
 * 앱이 화면에 없는 안드로이드: 시각은 가고 재생기의 소식도 오지만 타이머는 돌지 않는다.
 * 재생기는 시킨 간격(timeUpdateEventInterval)대로 흐르고, 위치를 옮기면 거기서 이어 간다
 */
function awayRunner({ player, engine }, rate = 1) {
  const from = Date.now();
  let gone = 0;
  let at = player.currentTime * 1000;
  let put = player.currentTime;
  engine.setAway(true);
  return (ms) => {
    const until = gone + ms;
    while (gone < until) {
      const step = player.timeUpdateEventInterval * 1000;
      gone += step;
      mock.timers.setTime(from + gone);
      if (player.currentTime !== put) at = player.currentTime * 1000;
      else if (player.playing) at += step * rate;
      put = player.currentTime = at / 1000;
      player.emit("timeUpdate", { currentTime: at / 1000 });
    }
    return at;
  };
}

describe("앱이 화면에 없을 때", () => {
  it("자리는 드물게만 알리고, 돌아오면 바로 지금 자리를 알린다", () => {
    const it = open({ video: false }, { duration: 300 });
    it.at(1000);
    it.player.currentTime = 1;
    let ticks = 0;
    it.engine.ticker.subscribe(() => (ticks += 1));
    const run = awayRunner(it);
    run(29_000);
    assert.equal(ticks, 0);
    run(2000);
    assert.equal(ticks, 1);
    // 두고 간 자리를 남길 때 쓰는 시계는 늘 맞다
    assert.equal(it.engine.clock.now(), 32_000);
    it.engine.setAway(false);
    assert.equal(it.engine.ticker.get(), 32_000);
  });

  it("타이머가 멈춰 있어도 반복 구간의 끝에서 바로 돌아간다", () => {
    const it = open({ video: false, atMs: 2000, loop: { start: 2000, end: 3000, on: true } });
    it.player.currentTime = 2;
    const run = awayRunner(it);
    const seen = [];
    for (let i = 0; i < 300; i += 1) seen.push(run(10));
    // 끝을 지나쳐도 한 번 소식이 오는 사이(20ms)를 넘지 않는다
    assert.ok(Math.max(...seen) <= 3020, `${Math.max(...seen)}`);
    assert.ok(seen.filter((ms, i) => i && ms < seen[i - 1]).length >= 2, "여러 번 돌았다");
    assert.equal(it.engine.getState().playing, true);
    // 끝에서 멀어지면 다시 여느 때처럼 듣는다
    assert.equal(it.player.timeUpdateEventInterval, 0.1);
  });

  it("배속해도 반복 구간의 끝을 지나치지 않는다", () => {
    const it = open({ video: false, atMs: 2000, rate: 1.5, loop: { start: 2000, end: 4000, on: true } });
    it.player.currentTime = 2;
    const run = awayRunner(it, 1.5);
    const seen = [];
    for (let i = 0; i < 400; i += 1) seen.push(run(10));
    assert.ok(Math.max(...seen) <= 4030, `${Math.max(...seen)}`);
  });

  it("잠금 화면에서 멈추면 멈춘 자리에서 멈춘 것으로 보고, 다시 틀면 이어 간다", () => {
    const it = open({ video: false });
    it.player.currentTime = 1;
    const run = awayRunner(it);
    run(5000);
    it.player.playing = false;
    it.player.emit("playingChange", { isPlaying: false });
    run(200);
    assert.equal(it.engine.getState().playing, true, "아직은 옮기느라 멈춘 것일 수 있다");
    run(200);
    assert.deepEqual([it.engine.getState().playing, it.engine.ticker.get()], [false, 6000]);
    it.player.playing = true;
    it.player.emit("playingChange", { isPlaying: true });
    run(1000);
    assert.deepEqual([it.engine.getState().playing, it.engine.clock.now()], [true, 7000]);
  });

  it("잠금 화면에서 옮기면 그 자리에서 이어 간다 (멈춰 있을 때도, 소리 싱크를 맞춰 두었어도)", () => {
    const it = open({ video: false }, { duration: 60 });
    it.engine.setSync(200);
    it.player.currentTime = 20;
    it.at(20_000);
    const run = awayRunner(it);
    run(1000);
    it.player.currentTime = 11;
    run(1000);
    assert.ok(Math.abs(it.engine.clock.now() - 11_700) <= 100, `${it.engine.clock.now()}`);
    it.player.playing = false;
    it.player.emit("playingChange", { isPlaying: false });
    run(1500);
    const rest = it.engine.ticker.get();
    assert.ok(Math.abs(rest - 11_900) <= 200, `${rest}`);
    it.player.currentTime = 40;
    run(1500);
    assert.equal(it.engine.ticker.get(), 40_000);
  });

  it("끝까지 다 틀면 재생기도 멈춰 둔다 (알림이 남지 않게)", () => {
    const it = open({ video: false });
    it.engine.setSync(300);
    it.player.currentTime = 9.5;
    it.at(9500);
    const run = awayRunner(it);
    run(400);
    it.player.playing = false;
    it.player.emit("playToEnd");
    it.player.emit("playingChange", { isPlaying: false });
    assert.equal(it.engine.getState().playing, true, "마지막 소리가 아직 들린다");
    run(400);
    assert.deepEqual([it.engine.getState().playing, it.engine.ticker.get(), it.player.calls.at(-1)], [false, 10_000, "pause"]);
  });
});

describe("다음 파일로 이어서 틀기", () => {
  /** 넘어간 횟수를 세는 엔진 */
  const chained = (it) => {
    const moved = { times: 0 };
    it.engine.setNext(() => {
      moved.times += 1;
      return true;
    });
    return { ...it, moved };
  };

  it("다 틀면 재생기를 멈추지 않고 넘긴다. 자리는 끝에 둔다", () => {
    const { player, engine, at, moved } = chained(open());
    at(9900);
    player.emit("playToEnd");
    assert.equal(moved.times, 1);
    assert.equal(player.calls.includes("pause"), false);
    assert.deepEqual([engine.getState().playing, engine.clock.now()], [true, 10_000]);
  });

  it("넘어갈 파일이 없으면 끝에서 멈춘다", () => {
    const { player, engine, at } = open();
    engine.setNext(() => false);
    at(9900);
    player.emit("playToEnd");
    assert.deepEqual([player.playing, engine.getState().playing, engine.ticker.get()], [false, false, 10_000]);
  });

  it("이 파일만 되풀이하거나 구간을 되풀이하는 동안에는 넘어가지 않는다", () => {
    const one = chained(open({ repeat: true }));
    one.player.emit("playToEnd");
    const part = chained(open({ loop: { start: 6000, end: 10_000, on: true } }));
    part.player.emit("playToEnd");
    assert.deepEqual([one.moved.times, part.moved.times, part.player.currentTime], [0, 0, 6]);
  });

  it("멈춰 둔 채로 끝까지 끌면 넘어가지 않고, 틀던 중에 끝까지 끌어 놓으면 넘어간다", () => {
    const { player, engine, moved } = chained(open());
    engine.pause();
    engine.scrubStart();
    engine.scrubTo(10_000);
    player.emit("playToEnd");
    engine.scrubEnd(10_000);
    player.emit("playToEnd");
    assert.deepEqual([moved.times, engine.getState().playing], [0, false]);
    engine.play();
    engine.scrubStart();
    engine.scrubTo(10_000);
    player.emit("playToEnd");
    assert.equal(moved.times, 0);
    engine.scrubEnd(10_000);
    assert.equal(moved.times, 1);
  });

  it("끄는 동안 끝에 닿았어도 앞에 놓으면 거기서 이어 튼다", () => {
    const { player, engine, moved } = chained(open({ video: false }));
    engine.scrubStart();
    engine.scrubTo(4000);
    player.playing = false;
    player.emit("playToEnd");
    player.emit("playingChange", { isPlaying: false });
    mock.timers.tick(1000);
    engine.scrubEnd(4000);
    assert.deepEqual([moved.times, player.currentTime, player.playing, engine.getState().playing], [0, 4, true, true]);
  });

  it("소리 싱크를 맞춘 영상은 마지막 소리가 들린 다음에 넘어간다", () => {
    const { sound, run, moved } = chained(openApart({ atMs: 9000 }));
    run(9100, 9900);
    mock.timers.tick(100);
    sound.playing = false;
    sound.emit("playToEnd");
    mock.timers.tick(150);
    assert.equal(moved.times, 0);
    mock.timers.tick(50);
    assert.equal(moved.times, 1);
  });

  it("이어서 트는 파일은 열리기 전부터 트는 중으로 보이고, 열리면 처음부터 튼다", () => {
    const player = fakePlayer();
    const engine = createMediaEngine(player, { ...START, playing: true });
    assert.deepEqual([engine.getState().status, engine.getState().playing], ["loading", true]);
    engine.attach();
    player.emit("statusChange", { status: "readyToPlay" });
    assert.deepEqual([player.playing, player.currentTime, engine.getState().status], [true, 0, "ready"]);
  });
});

describe("이어폰의 재생 버튼이 소리 대신 그림에 닿았을 때 (안드로이드)", () => {
  /** 그림만 틀어졌다는 소식 */
  const pressed = (picture) => {
    picture.playing = true;
    picture.emit("playingChange", { isPlaying: true });
  };

  it("멈춰 있었으면 소리를 튼다. 앱이 화면에 없으면 그림은 다시 세운다", () => {
    const { engine, picture, sound } = openApart({ splitButtons: true });
    engine.pause();
    mock.timers.tick(1000);
    pressed(picture);
    assert.deepEqual([engine.getState().playing, sound.playing, picture.playing], [true, true, true]);

    engine.pause();
    picture.pause();
    engine.setAway(true);
    mock.timers.tick(1000);
    pressed(picture);
    assert.deepEqual([engine.getState().playing, sound.playing, picture.playing], [true, true, false]);
  });

  it("시켜서 튼 것이면 그대로 두고, 멈추기 직전에 시킨 것이 늦게 되었으면 그림을 다시 멈춘다", () => {
    const { engine, picture, sound } = openApart({ splitButtons: true });
    pressed(picture);
    assert.deepEqual([engine.getState().playing, picture.playing], [true, true]);
    engine.pause();
    mock.timers.tick(100);
    pressed(picture);
    assert.deepEqual([engine.getState().playing, sound.playing, picture.playing], [false, false, false]);
    // 이미 멈춘 뒤에 온 옛 소식
    mock.timers.tick(1000);
    picture.emit("playingChange", { isPlaying: true });
    assert.equal(engine.getState().playing, false);
  });

  it("음원을 트는 동안에는 앞 영상의 그림을 다시 틀지 않는다", () => {
    const { engine, picture, sound } = openApart({ video: false, splitButtons: true });
    engine.pause();
    mock.timers.tick(1000);
    pressed(picture);
    assert.deepEqual([engine.getState().playing, sound.playing, picture.playing], [true, true, false]);
  });

  it("버튼을 따로 받지 않는 기기에서는 듣지 않는다", () => {
    const { engine, picture } = openApart();
    engine.pause();
    mock.timers.tick(1000);
    pressed(picture);
    assert.equal(engine.getState().playing, false);
  });
});
