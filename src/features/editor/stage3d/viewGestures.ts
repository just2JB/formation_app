import type { PanResponderCallbacks } from "react-native";
import { isTwoPointCurve } from "@/model/formationModel";
import { snapFacing } from "@/model/stage3d";
import type { CurveBend, XY } from "@/model/types";
import { LONG_PRESS_MS, buzz } from "../ui/buzz";
import { anyTouch, createOwnTouches, distOf, midOf, type TouchEventLike, type TouchLike } from "../ui/ownTouches";
import type { Handle } from "./bendHandles";
import type { StageScene } from "./scene";
import type { AreaMark, Formation3DProps } from "./types";

/** 이보다 덜 움직였으면 누르기 */
const TAP_PX = 6;
/** 방향 원의 둘레를 잡는 폭 (m) */
const RING_HIT = 0.45;
/** 같은 사람을 이 간격 안에 이만큼 누르면 만세 */
const CHEER_TAPS = 5;
const CHEER_GAP_MS = 450;
const CHEER_MS = 4000;

type Timer = ReturnType<typeof setTimeout> | null;
type Gesture =
  | { kind: "none" }
  | { kind: "ring"; deg: number }
  /** mid: 휘는 점이 직선 위에 있을 때의 자리 */
  | { kind: "curve"; handle: Handle; mid: XY; from: XY; moved: boolean; longPressed: boolean; timer: Timer }
  /** y: 잡은 높이 · start: 잡은 자리 (저장 좌표) */
  | { kind: "dancer"; id: string; ids: string[]; y: number; start: XY; from: XY; moved: boolean; additive: boolean }
  /** 빈 곳(또는 옮길 수 없는 사람): 끌면 화면 돌리기 */
  | { kind: "turn"; from: XY; last: XY; moved: boolean; additive: boolean; timer: Timer }
  | { kind: "area"; from: XY; to: XY; moved: boolean }
  | { kind: "pinch"; dist: number; mid: XY };
type Doing<K extends Gesture["kind"]> = Extract<Gesture, { kind: K }>;

const NOTHING: Gesture = { kind: "none" };

function stopTimer(g: Gesture) {
  if (!("timer" in g) || !g.timer) return;
  clearTimeout(g.timer);
  g.timer = null;
}

/** 휘는 점을 옮긴 뒤의 동선. 자리는 직선 위 제자리에서 벗어난 만큼으로 적는다 */
function bendTo({ bend, slot }: Handle, dx: number, dy: number): CurveBend {
  if (!bend || !isTwoPointCurve(bend)) return { dx, dy };
  return slot === 0 ? { ...bend, dx, dy } : { ...bend, dx2: dx, dy2: dy };
}

/**
 * 3D 무대의 손짓: 끌어서 돌려 보기, 두 손가락으로 확대 · 이동, 사람 고르기 · 끌기, 동선 휘기, 방향 원 돌리기, 영역 고르기.
 * 한 번 만들어 두고 쓴다. 지금 장면과 부를 함수는 손짓이 왔을 때 물어본다.
 */
export function createViewGestures(
  getScene: () => StageScene | null,
  getProps: () => Formation3DProps,
  getSize: () => { w: number; h: number },
  showArea: (mark: AreaMark) => void,
) {
  let now: Gesture = NOTHING;
  let taps: { id: string | null; n: number; at: number } = { id: null, n: 0, at: 0 };
  const cheers = new Set<ReturnType<typeof setTimeout>>();
  const fingers = createOwnTouches(getSize);

  /** 그대로 누르고 있으면 onLong. 끌기 시작하거나 떼면 타이머를 끈다 */
  const holdFor = (g: Doing<"curve" | "turn">, onLong: () => void) => {
    g.timer = setTimeout(() => {
      g.timer = null;
      if (now === g) onLong();
    }, LONG_PRESS_MS);
  };

  /** 하던 손짓을 끝내고 무엇이었는지 돌려준다 (손을 떼거나, 다른 손가락이 닿거나, 응답을 뺏겼을 때) */
  const settle = (): Gesture => {
    const g = now;
    now = NOTHING;
    stopTimer(g);
    if (g.kind === "ring") {
      getScene()?.setPull(null);
      getProps().facingRing?.onRotate(null, "end");
    }
    if (g.kind === "curve" && g.moved) getProps().onCurveEnd?.();
    if (g.kind === "dancer" && g.moved) getProps().onDragEnd?.();
    if (g.kind === "area") showArea(null);
    return g;
  };

  /* ───────── 누르기 ───────── */

  /** 손가락 쪽으로 원을 돌린다. 원이 없으면 null */
  const ringAngle = (scene: StageScene, at: XY): number | null => {
    const ring = scene.ringSpot;
    const p = ring && scene.floorAt(at, ring.y);
    if (!ring || !p) return null;
    scene.setPull(p);
    return snapFacing(p.x - ring.c.x, p.y - ring.c.y);
  };

  /** 방향 원의 둘레를 잡았나 */
  const pressRing = (scene: StageScene, at: XY) => {
    const { facingRing } = getProps();
    const ring = scene.ringSpot;
    const p = ring && facingRing ? scene.floorAt(at, ring.y) : null;
    if (!ring || !p || Math.abs(distOf(p, ring.c) - ring.r) >= RING_HIT) return false;
    const deg = ringAngle(scene, at) ?? 0;
    now = { kind: "ring", deg };
    facingRing?.onRotate(null, "start");
    facingRing?.onRotate(deg, "move");
    return true;
  };

  /** 동선의 휘는 점: 끌면 휘고, 꾹 누르면 점 1개 → 점 2개 → 곧게 */
  const pressCurve = (handle: Handle, from: XY) => {
    const { a, b, bend, slot, which, id } = handle;
    const two = isTwoPointCurve(bend);
    const t = !two ? 0.5 : slot === 0 ? 1 / 3 : 2 / 3;
    const mid = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    const g: Doing<"curve"> = { kind: "curve", handle, mid, from, moved: false, longPressed: false, timer: null };
    now = g;
    holdFor(g, () => {
      g.longPressed = true;
      buzz();
      getProps().onCurveLongPress?.(which, id, two);
    });
  };

  /** 빈 곳: 끌기 = 화면 돌리기, 꾹 누른 다음 끌기 = 영역 고르기 */
  const pressEmpty = (from: XY, additive: boolean) => {
    const g: Doing<"turn"> = { kind: "turn", from, last: from, moved: false, additive, timer: null };
    now = g;
    if (!getProps().onSelectArea) return;
    holdFor(g, () => {
      now = { kind: "area", from, to: from, moved: false };
      showArea({ armed: from });
      buzz();
    });
  };

  const press = (touch: TouchLike, e: TouchEventLike) => {
    const scene = getScene();
    now = NOTHING;
    if (!scene) return;
    const at = fingers.at(touch);
    if (pressRing(scene, at)) return;

    const { onCurveMove, onDragMove, selectedIds } = getProps();
    const handle = onCurveMove ? scene.handleAt(at) : null;
    if (handle) return pressCurve(handle, at);

    // 사람: 화면 돌리기 대신 끌어 옮기기 (고른 사람을 누르면 고른 사람 모두)
    const additive = Boolean(e.shiftKey || e.metaKey || e.ctrlKey);
    const id = onDragMove && !additive ? scene.dancerAt(at) : null;
    const y = id ? scene.heightOf(id) : 0;
    const start = id ? scene.floorAt(at, y) : null;
    if (!id || !start) return pressEmpty(at, additive);
    now = { kind: "dancer", id, ids: selectedIds.includes(id) ? selectedIds : [id], y, start, from: at, moved: false, additive };
  };

  /** 끌지 않고 뗐다: 그 자리 사람 고르기 */
  const tap = (at: XY, additive: boolean) => {
    const scene = getScene();
    if (!scene) return;
    const id = scene.dancerAt(at);
    getProps().onSelect(id, additive);
    // 숨은 기능: 같은 사람을 빠르게 여러 번 누르면 만세
    const time = Date.now();
    const again = id && taps.id === id && time - taps.at < CHEER_GAP_MS;
    taps = { id, n: again ? taps.n + 1 : 1, at: time };
    if (!id || taps.n < CHEER_TAPS) return;
    taps = { id: null, n: 0, at: 0 };
    if (scene.isCheering(id)) return;
    scene.setCheers(id, true);
    const timer = setTimeout(() => {
      cheers.delete(timer);
      getScene()?.setCheers(id, false);
    }, CHEER_MS);
    cheers.add(timer);
  };

  /* ───────── 끌기 ───────── */

  const drag = (at: XY) => {
    const scene = getScene();
    const g = now;
    if (!scene) return;
    if ("moved" in g && !g.moved && distOf(at, g.from) <= TAP_PX) return;
    switch (g.kind) {
      case "ring": {
        const deg = ringAngle(scene, at);
        if (deg == null || deg === g.deg) return;
        g.deg = deg;
        getProps().facingRing?.onRotate(deg, "move");
        return;
      }
      case "curve": {
        if (g.longPressed) return;
        g.moved = true;
        stopTimer(g);
        const p = scene.floorAt(at, 0.03);
        if (p) getProps().onCurveMove?.(g.handle.which, g.handle.id, bendTo(g.handle, p.x - g.mid.x, p.y - g.mid.y));
        return;
      }
      case "dancer": {
        const { selectedIds, onSelect, onDragMove } = getProps();
        if (!g.moved && !selectedIds.includes(g.id)) onSelect(g.id, false);
        g.moved = true;
        const p = scene.floorAt(at, g.y);
        if (p) onDragMove?.({ dx: p.x - g.start.x, dy: p.y - g.start.y }, g.id, g.ids);
        return;
      }
      case "turn":
        g.moved = true;
        stopTimer(g);
        scene.rotate(at.x - g.last.x, at.y - g.last.y);
        g.last = at;
        return;
      case "area":
        g.moved = true;
        g.to = at;
        showArea({ from: g.from, to: at });
    }
  };

  const startPinch = ([a, b]: readonly TouchLike[]) => {
    const p = fingers.at(a);
    const q = fingers.at(b);
    const next: Doing<"pinch"> = { kind: "pinch", dist: Math.max(1, distOf(p, q)), mid: midOf(p, q) };
    now = next;
    return next;
  };

  const pinch = (was: Doing<"pinch">, touches: readonly TouchLike[]) => {
    const { dist, mid } = startPinch(touches);
    getScene()?.zoom(dist / was.dist);
    getScene()?.panBy(mid.x - was.mid.x, mid.y - was.mid.y);
  };

  const release = () => {
    const g = settle();
    if (g.kind === "turn" && !g.moved) tap(g.last, g.additive);
    if (g.kind === "dancer" && !g.moved) tap(g.from, g.additive);
    if (g.kind === "area" && g.moved) {
      const { from: a, to: b } = g;
      const ids = getScene()?.dancersIn(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y));
      if (ids) getProps().onSelectArea?.(ids);
    }
  };

  /* ───────── 손가락 ───────── */

  const read = (e: { nativeEvent: unknown }) => e.nativeEvent as TouchEventLike;

  const pan: PanResponderCallbacks = {
    onPanResponderGrant: (e) => {
      const ev = read(e);
      const first = fingers.start(ev);
      const touches = fingers.of(ev);
      now = NOTHING;
      if (touches.length >= 2) startPinch(touches);
      else press(first, ev);
    },
    onPanResponderStart: (e) => {
      const ev = read(e);
      if (!fingers.join(ev)) return;
      const touches = fingers.of(ev);
      if (touches.length >= 2) {
        settle();
        startPinch(touches);
      } else if (touches.length === 1 && now.kind === "none") press(touches[0], ev);
    },
    onPanResponderMove: (e) => {
      const touches = fingers.of(read(e));
      if (touches.length === 1) drag(fingers.at(touches[0]));
      else if (touches.length >= 2 && now.kind === "pinch") pinch(now, touches);
    },
    onPanResponderEnd: (e) => {
      const ev = read(e);
      if (!fingers.leave(ev)) return;
      const [left, more] = fingers.of(ev);
      // 두 손가락 중 하나를 떼면 남은 손가락으로 이어서 돌린다
      if (now.kind === "pinch" && left && !more) {
        const at = fingers.at(left);
        now = { kind: "turn", from: at, last: at, moved: true, additive: false, timer: null };
      } else if (!left && anyTouch(ev)) release();
    },
    onPanResponderRelease: () => {
      fingers.clear();
      release();
    },
    onPanResponderTerminate: () => {
      fingers.clear();
      settle();
    },
  };

  const dispose = () => {
    stopTimer(now);
    cheers.forEach(clearTimeout);
    cheers.clear();
  };

  return { pan, dispose };
}
