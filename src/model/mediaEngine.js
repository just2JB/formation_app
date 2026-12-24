import { clampRate } from "./formationModel.js";
import { NO_LOOP, activeLoop, loopStartPoint, withLoopOn, withLoopPoint } from "./loop.js";
import { createHeardLine } from "./soundSync.js";
import { createTicker } from "./ticker.js";

/**
 * 영상 · 음원 재생기(expo-video)를 부리는 곳: 위치 옮기기 · 구간 반복 · 막대 끌기 · 소리 싱크.
 * 화면(React)과 떼어 둔다: 위치는 ticker 로만 알려 재생 중에 화면을 다시 그리지 않고, 재생기 없이도 시험할 수 있다.
 *
 * 재생기가 말하는 위치는 소리의 위치다. 화면에는 그 소리가 들리는 때에 맞춰 보인다 (소리 싱크, model/soundSync.js).
 */

/** 재생기가 위치를 알려 주는 간격 (ms) */
export const TICK_MS = 100;
/** 옮긴 뒤에도 옮기기 전 위치가 늦게 오는 동안 (ms). 그동안 NEAR_MS 보다 먼 위치는 옛 위치로 보고 버린다 */
const SETTLE_MS = 800;
const NEAR_MS = 400;
/** 막대를 끄는 동안 영상을 따라 옮기는 간격 (ms) */
const SCRUB_MS = 100;
/** 위치를 옮기거나 불러오느라 잠깐 멈춘 것과 정말 멈춘 것을 가리는 시간 (ms) */
const STOP_WAIT_MS = 300;

/**
 * @typedef {import("expo-video").VideoPlayer} VideoPlayer
 * @typedef {import("./loop.js").LoopRange} LoopRange
 * @typedef {{
 *   status: "loading" | "ready" | "error",
 *   playing: boolean,
 *   durationMs: number,
 *   rate: number,
 *   loop: LoopRange,
 *   repeat: boolean,
 * }} MediaState  durationMs: 모르면 0 · repeat: 끝나면 처음부터
 * @typedef {{
 *   video: boolean,
 *   atMs: number,
 *   durationMs: number,
 *   rate: number,
 *   loop: LoopRange,
 *   repeat: boolean,
 *   pausesItself: boolean,
 * }} MediaStart  pausesItself: 끄는 동안 재생기가 스스로 멈추는지 (안드로이드)
 */

/**
 * @param {VideoPlayer} picture 그림을 보이는 재생기. 소리도 이 재생기가 낸다 (attach 에 다른 재생기를 주면 그쪽이 낸다)
 * @param {MediaStart} start
 */
export function createMediaEngine(picture, start) {
  const ticker = createTicker(start.atMs);
  const line = createHeardLine(() => Date.now());
  line.start(start.atMs);
  /** @type {MediaState} */
  let state = { status: "loading", playing: false, durationMs: start.durationMs, rate: start.rate, loop: start.loop, repeat: start.repeat };
  /** @type {Set<() => void>} */
  const listeners = new Set();
  /** 소리를 내는 재생기 */
  let player = picture;
  /** 그림은 clock 을 보고 따로 따라온다 */
  const apart = () => player !== picture;
  /** 소리 싱크 (ms) */
  let sync = 0;
  /** 처음 열렸을 때 한 번만 저절로 튼다 */
  let opened = false;
  /** 옮긴 자리. 재생기가 그 자리를 알려 올 때까지 둔다 @type {{ at: number, until: number } | null} */
  let aim = null;
  /** 이 자리에서 소리가 흐르기를 기다리는 중 (ms) @type {number | null} */
  let waiting = null;
  /** 막대를 끄는 중 @type {{ resume: boolean, movedAt: number } | null} */
  let scrub = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let loopTimer = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let stopTimer = null;
  /** 소리는 끝났고, 화면이 마지막 소리까지 가기를 기다리는 중 @type {ReturnType<typeof setTimeout> | null} */
  let endTimer = null;

  /** @param {Partial<MediaState>} part */
  function update(part) {
    const next = { ...state, ...part };
    if (/** @type {(keyof MediaState)[]} */ (Object.keys(part)).every((key) => state[key] === next[key])) return;
    state = next;
    listeners.forEach((fn) => fn());
  }
  const endMs = () => state.durationMs || Infinity;
  /** @param {number} ms */
  const within = (ms) => Math.max(0, Math.min(ms, endMs()));

  /** 소리가 재생기의 말보다 이만큼 늦게 들린다. 그림과 소리를 한 재생기가 내면 옮길 수 없다 */
  const late = () => (start.video && !apart() ? 0 : sync);
  /** 지금 들리는 자리 */
  const heard = () => within(line.look(late(), state.rate).at);

  function dropLoopTimer() {
    if (loopTimer) clearTimeout(loopTimer);
    loopTimer = null;
  }
  function dropStopTimer() {
    if (stopTimer) clearTimeout(stopTimer);
    stopTimer = null;
  }
  function dropTimers() {
    dropLoopTimer();
    if (endTimer) clearTimeout(endTimer);
    endTimer = null;
  }

  /** 구간 반복이 켜져 있으면 파일 전체 반복은 쉰다 */
  function applyRepeat() {
    player.loop = state.repeat && !state.loop.on;
  }

  /** 소리를 그 자리로 @param {number} at */
  function put(at) {
    dropTimers();
    aim = { at, until: Date.now() + SETTLE_MS };
    waiting = at;
    player.currentTime = at / 1000;
  }

  /** 사용자가 옮겼다: 화면도 바로 그 자리로 간다 @param {number} ms */
  function seek(ms) {
    const at = within(ms);
    put(at);
    line.start(at);
    ticker.set(at);
  }

  /** 반복 구간의 끝에 닿았다: 화면은 앞의 소리가 다 들린 다음에 넘어간다 @param {{ start: number, end: number }} range */
  function turn(range) {
    line.note(within(range.end));
    put(range.start);
    line.turn(range.start);
    ticker.set(heard());
  }

  function play() {
    dropStopTimer();
    const at = loopStartPoint(ticker.get(), state.loop, endMs());
    if (at !== ticker.get()) seek(at);
    else {
      dropTimers();
      waiting = at;
      line.start(at);
    }
    player.play();
    update({ playing: true });
  }

  /** 멈췄다. 소리가 앞서 가 있었으면 들리던 자리로 되돌려 둔다 */
  function rest() {
    if (late()) seek(heard());
    else {
      dropTimers();
      line.start(ticker.get());
    }
    update({ playing: false });
  }

  function pause() {
    player.pause();
    rest();
  }

  /* ───────── 재생기가 알려 오는 것 ───────── */

  /** @param {number} sec */
  function learn(sec) {
    if (Number.isFinite(sec) && sec > 0) update({ durationMs: Math.round(sec * 1000) });
  }

  /** @param {boolean} on */
  function onPlaying(on) {
    dropStopTimer();
    if (on) {
      update({ playing: true });
      return;
    }
    // 전화가 오거나 다른 앱이 소리를 가져가 멈춘 것만 멈춘 것으로 본다
    stopTimer = setTimeout(() => {
      stopTimer = null;
      if (state.playing && !player.playing && !scrub && !endTimer && player.status !== "loading") rest();
    }, STOP_WAIT_MS);
  }

  /** @param {number} ms */
  function onTime(ms) {
    // 조각난 mp4(화면 녹화 · 내려받은 영상)는 읽어 가면서 전체 길이를 안다
    learn(player.duration);
    if (scrub || endTimer) return;
    if (aim) {
      if (Math.abs(ms - aim.at) > NEAR_MS && Date.now() < aim.until) return;
      aim = null;
    }
    if (!state.playing) {
      // 소리를 앞당겨 두었으면 멈춘 자리는 화면이 정한다
      if (late()) return;
      // 끝까지 간 뒤에는 전체 길이보다 조금 뒤를 말하기도 한다 (안드로이드)
      const at = within(ms);
      line.start(at);
      ticker.set(at);
      return;
    }
    if (waiting != null) {
      // 틀었지만 아직 소리가 흐르기 전
      if (ms <= waiting && ms > waiting - NEAR_MS) return;
      // 처음 온 소식보다 조금 전부터 흐르고 있었다
      if (ms > waiting && ms < waiting + NEAR_MS) line.note(waiting, (ms - waiting) / state.rate);
      waiting = null;
    }
    const range = activeLoop(state.loop, endMs());
    if (range) {
      const left = (range.end - ms) / state.rate;
      if (left <= 0) {
        turn(range);
        return;
      }
      // 다음 소식은 이미 지난 뒤에 온다 → 끝나는 때에 맞춰 돌아간다
      if (left < TICK_MS * 1.5) loopTimer ??= setTimeout(() => turn(range), left);
    }
    // 전체 반복으로 처음으로 돌아갔다
    if (ms < line.last() - NEAR_MS) line.turn(ms);
    line.note(ms);
    ticker.set(heard());
  }

  function onEnd() {
    const range = activeLoop(state.loop, endMs());
    if (range) {
      turn(range);
      player.play();
      return;
    }
    aim = null;
    if (state.repeat) return;
    dropTimers();
    const finish = () => {
      endTimer = null;
      line.start(state.durationMs);
      ticker.set(state.durationMs);
      update({ playing: false });
    };
    if (late() > 0) endTimer = setTimeout(finish, late());
    else finish();
  }

  return {
    ticker,
    /** 따로 트는 그림이 따라갈 시계 */
    clock: {
      now: () => (state.playing && !scrub ? heard() : ticker.get()),
      running: () => state.playing && !scrub && line.look(late(), state.rate).on,
      soon: () => state.playing && !scrub,
    },
    getState: () => state,
    /** @param {() => void} fn */
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    /**
     * 이 재생기로 소리를 내고 소식을 듣기 시작한다. 돌려준 함수를 부르면 그만 듣는다.
     * 보던 중에 다른 재생기로 바꾸면 하던 자리에서 이어 튼다
     * @param {VideoPlayer} [sound]
     */
    attach(sound = picture) {
      player = sound;
      sound.preservesPitch = true;
      sound.playbackRate = state.rate;
      sound.timeUpdateEventInterval = TICK_MS / 1000;
      applyRepeat();
      let fresh = true;
      /** @param {string} status */
      const onStatus = (status) => {
        if (status === "error") update({ status: "error", playing: false });
        if (status !== "readyToPlay") return;
        learn(sound.duration);
        update({ status: "ready" });
        if (!fresh) return;
        fresh = false;
        // 처음 열렸으면 두고 간 자리에서 바로 튼다
        const go = !opened || state.playing;
        opened = true;
        if (ticker.get() > 0) seek(ticker.get());
        if (go) play();
      };
      const subs = [
        sound.addListener("statusChange", (e) => onStatus(e.status)),
        sound.addListener("sourceLoad", (e) => learn(e.duration)),
        sound.addListener("playingChange", (e) => onPlaying(e.isPlaying)),
        sound.addListener("timeUpdate", (e) => onTime(e.currentTime * 1000)),
        sound.addListener("playToEnd", onEnd),
      ];
      onStatus(sound.status);
      return () => {
        dropTimers();
        dropStopTimer();
        subs.forEach((sub) => sub.remove());
      };
    },

    play,
    pause,
    toggle: () => (state.playing ? pause() : play()),
    seek,
    /** @param {number} ms */
    seekBy: (ms) => seek(ticker.get() + ms),
    /** 소리 싱크 @param {number} ms */
    setSync(ms) {
      sync = ms;
    },

    scrubStart() {
      dropTimers();
      scrub = { resume: state.playing, movedAt: 0 };
      // 음원은 놓을 때 한 번만 옮긴다 (끄는 동안 계속 옮기면 소리가 끊긴다)
      if (!start.video) return;
      picture.scrubbingModeOptions = { scrubbingModeEnabled: true };
      picture.seekTolerance = { toleranceBefore: 0.25, toleranceAfter: 0.25 };
      if (apart() || !start.pausesItself) player.pause();
    },
    /** @param {number} ms */
    scrubTo(ms) {
      ticker.set(ms);
      const now = Date.now();
      // 소리와 따로 트는 그림은 clock 을 보고 온다
      if (!start.video || apart() || !scrub || now - scrub.movedAt < SCRUB_MS) return;
      scrub.movedAt = now;
      picture.currentTime = ms / 1000;
    },
    /** @param {number} ms */
    scrubEnd(ms) {
      const resume = scrub?.resume;
      scrub = null;
      if (start.video) {
        picture.scrubbingModeOptions = { scrubbingModeEnabled: false };
        picture.seekTolerance = {};
      }
      seek(ms);
      if (resume) player.play();
    },

    /** @param {number} next */
    setRate(next) {
      const rate = clampRate(next);
      dropLoopTimer();
      player.playbackRate = rate;
      update({ rate });
    },
    /** @param {"start" | "end"} which */
    setLoopPoint(which) {
      dropLoopTimer();
      update({ loop: withLoopPoint(state.loop, which, ticker.get()) });
      applyRepeat();
    },
    /** @param {boolean} on */
    setLoopOn(on) {
      dropLoopTimer();
      update({ loop: withLoopOn(state.loop, on) });
      applyRepeat();
    },
    clearLoop() {
      dropLoopTimer();
      update({ loop: NO_LOOP });
      applyRepeat();
    },
    /** @param {boolean} repeat */
    setRepeat(repeat) {
      update({ repeat });
      applyRepeat();
    },
  };
}
