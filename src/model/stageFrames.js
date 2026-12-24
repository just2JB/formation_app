import { easeInOut, interpolatePositions, stateAt } from "./formationModel.js";

/**
 * 재생 위치에 따라 바뀌는 무대 모습.
 *
 * 재생 중에는 자리가 프레임마다 바뀐다. 그것을 화면 상태(state)로 두면 편집 화면 전체를 다시 그리므로,
 * 대형이 바뀔 때만 달라지는 값(spot)과 프레임마다 달라지는 값(frame)을 나눈다. 프레임은 무대가 직접 구독해 점만 옮긴다.
 *
 * @typedef {{ x: number, y: number, facing?: number, level?: number }} Point
 * @typedef {Record<string, Point>} Positions
 * @typedef {{ dx: number, dy: number, dx2?: number, dy2?: number }} CurveBend
 * @typedef {{ start: number, end: number, arrive: number }} Span
 * @typedef {{ index: number, moving: boolean, fromIndex: number | null }} Spot
 *   지금 대형 번호 · 앞 대형에서 옮겨 오는 중인지
 * @typedef {{ positions: Positions, passed: number }} StageFrame  passed: 옮겨 가는 동선에서 지나온 만큼 (0~1)
 * @typedef {{ get: () => StageFrame, subscribe: (fn: () => void) => () => void }} StageFrames
 * @typedef {{ kind: "jump" | "tween", from: Positions, curves: Record<string, CurveBend> | null, progress: import("./ticker.js").Ticker }} StageMotion
 *   누른 대형으로 옮겨 가기(jump) · 고친 자리로 옮겨 가기(tween)
 */

/** 대형 번호와 이동 여부를 숫자 하나로 (구독하는 쪽이 값이 바뀌었는지 바로 견주게) */
export function spotKey(doc, t, times) {
  const { index, moving } = stateAt(doc, t, times);
  return index * 2 + (moving ? 1 : 0);
}

/** @returns {Spot} */
export function spotOf(key) {
  const index = key >> 1;
  const moving = key % 2 === 1;
  return { index, moving, fromIndex: moving ? index - 1 : null };
}

/** 움직이지 않는 자리 (미리보기) */
export function fixedFrames(positions) {
  const frame = { positions, passed: 0 };
  return { get: () => frame, subscribe: () => () => {} };
}

/**
 * @param {{
 *   doc: { formations: { positions: Positions, curves?: Record<string, CurveBend> }[] },
 *   times: Span[],
 *   time: import("./ticker.js").Ticker,
 *   index: number,
 *   follow: boolean,
 *   motion?: StageMotion | null,
 * }} options  index: 멈춰 있을 때 보일 대형 · follow: 재생 위치의 대형을 따른다 (재생 중 · 재생 모드)
 * @returns {StageFrames}
 */
export function createStageFrames({ doc, times, time, index, follow, motion = null }) {
  const { formations } = doc;

  const at = (t, p) => {
    const live = stateAt(doc, t, times);
    const to = formations[follow || live.moving ? live.index : index] ?? formations[0];
    const from = live.moving ? formations[live.fromIndex]?.positions : null;
    const spot = from ? interpolatePositions(from, to.positions, live.progress, to.curves) : (to?.positions ?? {});
    return {
      positions: motion ? interpolatePositions(motion.from, spot, p, motion.curves) : spot,
      passed: from ? easeInOut(live.progress) : 0,
    };
  };

  let frame = null;
  let seenT = 0;
  let seenP = 0;
  return {
    // 같은 순간을 여러 곳에서 물으므로 셈한 것을 두었다 쓴다. 머무는 동안은 늘 같은 것을 준다
    get() {
      const t = time.get();
      const p = motion ? motion.progress.get() : 1;
      if (frame && t === seenT && p === seenP) return frame;
      seenT = t;
      seenP = p;
      const next = at(t, p);
      if (!frame || next.positions !== frame.positions || next.passed !== frame.passed) frame = next;
      return frame;
    },
    subscribe(fn) {
      const offTime = time.subscribe(fn);
      const offMotion = motion?.progress.subscribe(fn);
      return () => {
        offTime();
        offMotion?.();
      };
    },
  };
}

/**
 * 무대에 그릴 앞뒤 대형의 동선.
 * ghost: 이전 대형 자리 (거기서 curves 로 온다) · next: 다음 대형 자리 (nextCurves 로 간다)
 * 이동 중이면 그 이동의 출발(nextFrom)과 도착을 next 로 보인다. 누른 대형으로 옮겨 가는 동안(jump)은 떠난 자리만.
 * @param {{
 *   formations: { positions: Positions, curves?: Record<string, CurveBend> }[],
 *   spot: Spot, jump?: StageMotion | null, showGhost: boolean, showNext: boolean,
 * }} options
 */
export function stageTrails({ formations, spot, jump = null, showGhost, showNext }) {
  const now = formations[spot.index];
  const left = spot.moving && !jump ? (formations[spot.index - 1]?.positions ?? null) : null;
  const goal = !showNext || jump ? null : left ? now : (formations[spot.index + 1] ?? null);
  const came = jump ? jump.from : spot.moving ? null : (formations[spot.index - 1]?.positions ?? null);
  return {
    ghost: showGhost ? came : null,
    curves: jump ? null : (now.curves ?? null),
    next: goal?.positions ?? null,
    nextFrom: goal ? left : null,
    nextCurves: goal?.curves ?? null,
  };
}
