import { clampRate } from "./formationModel.js";
import { NO_LOOP, activeLoop, loopStartPoint, withLoopOn, withLoopPoint } from "./loop.js";
import { createTicker } from "./ticker.js";

/**
 * 영상 · 음원 재생기(expo-video)를 부리는 곳: 위치 옮기기 · 구간 반복 · 막대 끌기.
 * 화면(React)과 떼어 둔다: 위치는 ticker 로만 알려 재생 중에 화면을 다시 그리지 않고, 재생기 없이도 시험할 수 있다.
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
 * @param {import("expo-video").VideoPlayer} player
 * @param {MediaStart} start
 */
export function createMediaEngine(player, start) {
  const ticker = createTicker(start.atMs);
  /** @type {MediaState} */
  let state = { status: "loading", playing: false, durationMs: start.durationMs, rate: start.rate, loop: start.loop, repeat: start.repeat };
  /** @type {Set<() => void>} */
  const listeners = new Set();
  /** 처음 열렸을 때 한 번만 튼다 */
  let opened = false;
  /** 옮긴 자리. 재생기가 그 자리를 알려 올 때까지 둔다 @type {{ at: number, until: number } | null} */
  let aim = null;
  /** 막대를 끄는 중 @type {{ resume: boolean, movedAt: number } | null} */
  let scrub = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let loopTimer = null;
  /** @type {ReturnType<typeof setTimeout> | null} */
  let stopTimer = null;

  /** @param {Partial<MediaState>} part */
  function update(part) {
    const next = { ...state, ...part };
    if (/** @type {(keyof MediaState)[]} */ (Object.keys(part)).every((key) => state[key] === next[key])) return;
    state = next;
    listeners.forEach((fn) => fn());
  }
  const endMs = () => state.durationMs || Infinity;

  function dropLoopTimer() {
    if (loopTimer) clearTimeout(loopTimer);
    loopTimer = null;
  }
  function dropStopTimer() {
    if (stopTimer) clearTimeout(stopTimer);
    stopTimer = null;
  }

  /** 구간 반복이 켜져 있으면 파일 전체 반복은 쉰다 */
  function applyRepeat() {
    player.loop = state.repeat && !state.loop.on;
  }

  /** @param {number} ms */
  function seek(ms) {
    const at = Math.max(0, Math.min(ms, endMs()));
    dropLoopTimer();
    aim = { at, until: Date.now() + SETTLE_MS };
    ticker.set(at);
    player.currentTime = at / 1000;
  }

  function play() {
    const from = loopStartPoint(ticker.get(), state.loop, endMs());
    if (from !== ticker.get()) seek(from);
    player.play();
    update({ playing: true });
  }

  function pause() {
    dropLoopTimer();
    player.pause();
    update({ playing: false });
  }

  /* ───────── 재생기가 알려 오는 것 ───────── */

  /** @param {number} sec */
  function learn(sec) {
    if (Number.isFinite(sec) && sec > 0) update({ durationMs: Math.round(sec * 1000) });
  }

  /** @param {string} status */
  function onStatus(status) {
    if (status === "error") update({ status: "error", playing: false });
    if (status !== "readyToPlay") return;
    learn(player.duration);
    update({ status: "ready" });
    if (opened) return;
    // 처음 열렸다: 두고 간 자리에서 바로 튼다
    opened = true;
    if (ticker.get() > 0) seek(ticker.get());
    play();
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
      if (!player.playing && !scrub && player.status !== "loading") update({ playing: false });
    }, STOP_WAIT_MS);
  }

  /** @param {number} ms */
  function onTime(ms) {
    // 조각난 mp4(화면 녹화 · 내려받은 영상)는 읽어 가면서 전체 길이를 안다
    learn(player.duration);
    if (scrub) return;
    if (aim) {
      if (Math.abs(ms - aim.at) > NEAR_MS && Date.now() < aim.until) return;
      aim = null;
    }
    const range = state.playing ? activeLoop(state.loop, endMs()) : null;
    if (range) {
      const left = (range.end - ms) / state.rate;
      if (left <= 0) {
        seek(range.start);
        return;
      }
      // 다음 소식은 이미 지난 뒤에 온다 → 끝나는 때에 맞춰 돌아간다
      if (left < TICK_MS * 1.5) loopTimer ??= setTimeout(() => seek(range.start), left);
    }
    ticker.set(ms);
  }

  function onEnd() {
    const range = activeLoop(state.loop, endMs());
    if (range) {
      seek(range.start);
      player.play();
      return;
    }
    aim = null;
    if (state.repeat) return;
    ticker.set(state.durationMs);
    update({ playing: false });
  }

  return {
    ticker,
    getState: () => state,
    /** @param {() => void} fn */
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    /** 재생기의 소식을 듣기 시작한다. 돌려준 함수를 부르면 그만 듣는다 */
    attach() {
      player.preservesPitch = true;
      player.playbackRate = state.rate;
      player.timeUpdateEventInterval = TICK_MS / 1000;
      applyRepeat();
      const subs = [
        player.addListener("statusChange", (e) => onStatus(e.status)),
        player.addListener("sourceLoad", (e) => learn(e.duration)),
        player.addListener("playingChange", (e) => onPlaying(e.isPlaying)),
        player.addListener("timeUpdate", (e) => onTime(e.currentTime * 1000)),
        player.addListener("playToEnd", onEnd),
      ];
      onStatus(player.status);
      return () => {
        dropLoopTimer();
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

    scrubStart() {
      dropLoopTimer();
      scrub = { resume: state.playing, movedAt: 0 };
      // 음원은 놓을 때 한 번만 옮긴다 (끄는 동안 계속 옮기면 소리가 끊긴다)
      if (!start.video) return;
      player.scrubbingModeOptions = { scrubbingModeEnabled: true };
      player.seekTolerance = { toleranceBefore: 0.25, toleranceAfter: 0.25 };
      if (!start.pausesItself) player.pause();
    },
    /** @param {number} ms */
    scrubTo(ms) {
      ticker.set(ms);
      const now = Date.now();
      if (!start.video || !scrub || now - scrub.movedAt < SCRUB_MS) return;
      scrub.movedAt = now;
      player.currentTime = ms / 1000;
    },
    /** @param {number} ms */
    scrubEnd(ms) {
      const resume = scrub?.resume;
      scrub = null;
      if (start.video) {
        player.scrubbingModeOptions = { scrubbingModeEnabled: false };
        player.seekTolerance = {};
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
