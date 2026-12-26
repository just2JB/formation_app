/**
 * 재생 중인 타임라인이 고르게 흐르도록 하는 계산.
 *
 * 재생 위치는 JS 가 정하고(Ticker), 스크롤은 화면을 그리는 쪽이 프레임마다 옮긴다.
 * JS 는 가끔만 "지금 여기, 이 빠르기"라고 알리고(createGlideSignals), 그리는 쪽은 그 사이를 이어서 간다(glideStep).
 * 그래서 프레임마다 네이티브를 부르지 않고, JS 가 바빠서 늦어도 타임라인은 끊기지 않는다.
 *
 * @typedef {{ no: number, turn: number, at: number, rate: number }} GlideSignal
 *   no: 몇 번째 알림 · turn: 이어지지 않고 건너뛴 횟수 · at: 재생 위치 (ms) · rate: 빠르기 (멈춰 있으면 0)
 * @typedef {{ no: number, turn: number, at: number, aim: number, quiet: number }} GlideState
 *   at: 보이는 위치 (ms) · aim: 알림대로면 있어야 할 위치 · quiet: 마지막 알림 뒤로 지난 시간
 * 한 프레임에 알림이 두 번 오면 앞의 것은 보지 못한다. 건너뛴 것을 놓치지 않게 횟수(turn)로 견준다
 */

/** 알리는 사이 (ms) */
const EVERY_MS = 100;
/** 짐작한 자리와 이보다 멀면 이어서 가지 않고 바로 옮긴다 (되감기 · 구간 반복 · 카드 누르기) */
const JUMP_MS = 150;
/** 알림이 이만큼 끊기면 멈춰서 기다린다 */
const QUIET_MS = 300;
/** 조금 어긋난 것은 이 시간에 걸쳐 나눠 맞춘다 */
const SETTLE_MS = 120;
/** 한 프레임으로 볼 가장 긴 시간 */
const FRAME_MAX_MS = 100;

/** @type {GlideState} */
export const GLIDE_START = { no: 0, turn: 0, at: 0, aim: 0, quiet: 0 };

/** JS 쪽: 재생 위치가 바뀔 때마다 부르고, 돌려준 것이 있을 때만 알린다 */
export function createGlideSignals() {
  let no = 0;
  let turn = 0;
  let before = 0;
  /** @type {{ at: number, rate: number, wall: number } | null} */
  let sent = null;
  return {
    /** 다음 알림은 건너뛴 자리로 친다 (멈췄다 다시 틀 때 · 손으로 밀고 난 뒤) */
    reset() {
      sent = null;
    },
    /**
     * @param {number} at 재생 위치 (ms)
     * @param {number} rate 배속
     * @param {number} wall 지금 시각 (ms)
     * @returns {GlideSignal | null}
     */
    next(at, rate, wall) {
      const off = sent ? at - (sent.at + sent.rate * (wall - sent.wall)) : 0;
      const jump = !sent || Math.abs(off) > JUMP_MS;
      // 건너뛴 자리에서는 틀 준비를 하느라 멈춰 있을 수 있다: 다음 위치가 앞으로 간 것을 보고 나서 흐른다
      const going = jump || !sent ? 0 : at > before ? rate : sent.rate;
      before = at;
      if (!jump && sent && going === sent.rate && wall - sent.wall < EVERY_MS) return null;
      no += 1;
      if (jump) turn += 1;
      sent = { at, rate: going, wall };
      return { no, turn, at, rate: going };
    },
  };
}

/**
 * 그리는 쪽: 한 프레임 뒤의 위치
 * @param {GlideState} state
 * @param {GlideSignal} signal 마지막 알림
 * @param {number} frameMs 앞 프레임에서 지난 시간
 * @param {number} endMs 여기까지만 간다
 * @returns {GlideState}
 */
export function glideStep(state, signal, frameMs, endMs) {
  "worklet";
  const { no, turn } = signal;
  if (turn !== state.turn) return { no, turn, at: signal.at, aim: signal.at, quiet: 0 };
  const fresh = no !== state.no;
  const dt = Math.min(FRAME_MAX_MS, Math.max(0, frameMs));
  const quiet = fresh ? 0 : state.quiet + dt;
  const step = quiet < QUIET_MS ? signal.rate * dt : 0;
  const aim = Math.min(endMs, fresh ? signal.at : state.aim + step);
  const at = state.at + step;
  const settled = at + (aim - at) * (1 - Math.exp(-dt / SETTLE_MS));
  // 흐르는 동안에는 뒤로 가지 않는다
  return { no, turn, at: Math.min(endMs, signal.rate > 0 ? Math.max(state.at, settled) : settled), aim, quiet };
}
