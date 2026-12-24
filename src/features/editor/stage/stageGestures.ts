import type { Dispatch, SetStateAction } from "react";
import type { PanResponderCallbacks } from "react-native";
import { isTwoPointCurve } from "@/model/formationModel";
import type { CurveBend, XY } from "@/model/types";
import { LONG_PRESS_MS, buzz } from "../ui/buzz";
import { anyTouch, createOwnTouches, distOf, midOf, type TouchEventLike, type TouchLike } from "../ui/ownTouches";
import type { StageMouse } from "../ui/pointerInput";
import { lerpPoint } from "./geometry";
import {
  anchorAt,
  curveHandleAt,
  dancerAt,
  dancersInside,
  distMarkAt,
  markAt,
  onRing,
  ringAngle,
  toStage,
  viewHolding,
  type CurveHit,
  type StageLayout,
} from "./stageLayout";
import { clampStageZoom, type StageViewState } from "./stageView";
import type { CurveWhich, DistPin, Shift } from "./types";

/** 이만큼 움직여야 끌기 */
const DRAG_THRESHOLD_PX = 4;

export type StageHandlers = {
  /** 고른 사람이 바뀔 때 (누르기 · 영역 고르기 · 빈 곳 누르기) */
  onSelectionChange: (ids: string[]) => void;
  /** 끄는 중. by: 잡은 자리에서 끈 만큼 (m) · grabbedId: 손가락으로 잡은 사람 · ids: 함께 옮길 사람들 */
  onDragMove: (by: Shift, grabbedId: string, ids: string[]) => void;
  onDragEnd: () => void;
  /** 동선 곡선 편집 (이전 · 다음 대형 동선 모두) */
  onCurveMove?: (which: CurveWhich, dancerId: string, bend: CurveBend) => void;
  onCurveEnd?: () => void;
  /** 동선 원 꾹 누르기: 점 1개(또는 직선) → 점 2개, 점 2개 → 곧게 */
  onCurveLongPress?: (which: CurveWhich, dancerId: string, isTwoPoint: boolean) => void;
  /** 댄서 꾹 누르기: 그 자리 메뉴 (pageX · pageY = 누른 자리) */
  onDancerMenu?: (ids: string[], pageX: number, pageY: number) => void;
  /** 빈 무대 오른쪽 버튼 (웹 빌드에서만. 터치로 꾹 누르면 영역 고르기) */
  onStageMenu?: (point: XY, pageX: number, pageY: number) => void;
  /** 마킹 편집 */
  onSelectMark?: (id: string | null) => void;
  onAddMark?: (point: XY) => void;
  onMoveMark?: (id: string, point: XY) => void;
  onMoveMarkEnd?: () => void;
};

/** 손짓하는 동안 무대에 덧그릴 것 (자리는 저장 좌표) */
export type StageOverlay = {
  /** 눌러서 고정한 거리 강조선 */
  setDistPin: Dispatch<SetStateAction<DistPin>>;
  /** 영역 고르기 상자의 두 꼭짓점 */
  setMarquee: (box: { a: XY; b: XY } | null) => void;
  /** 꾹 눌러 영역 고르기가 준비된 자리 */
  setArmedAt: (at: XY | null) => void;
  /** 방향 원을 잡고 있는 손가락 자리 (가운데에서 선을 이어 잡힌 걸 보여 준다) */
  setRingTouch: (at: XY | null) => void;
};

type Timer = ReturnType<typeof setTimeout> | null;
/** from: 누른 화면 자리(px) · start: 누른 무대 자리(저장 좌표). 끄는 만큼은 무대 좌표로 뺀다: 도중에 무대 크기가 바뀌어도 손가락 아래에 있게 */
type Gesture =
  | { kind: "none" }
  /** 핀치 중 손가락이 떨어지거나 더 닿음: 모두 뗄 때까지 아무것도 안 한다 */
  | { kind: "pinchDone" }
  | { kind: "pinch"; anchor: XY; dist: number; zoom: number }
  | { kind: "pan"; from: XY; view: StageViewState }
  | { kind: "dist"; pin: NonNullable<DistPin> }
  /** deg: 지금 보낸 방향 (45° 칸이 바뀔 때만 다시 보낸다) */
  | { kind: "ring"; deg: number }
  | {
      kind: "dancer";
      id: string;
      ids: string[];
      from: XY;
      start: XY;
      moved: boolean;
      canDrag: boolean;
      /** 여러 명을 고른 상태에서 한 명을 그냥 누르면(끌지 않으면) 그 사람만 남긴다 */
      narrowOnTap: boolean;
      longPressed: boolean;
      timer: Timer;
    }
  | { kind: "curve"; hit: CurveHit; from: XY; start: XY; moved: boolean; longPressed: boolean; timer: Timer }
  /** 빈 곳: 끌면 화면 이동, 꾹 누른 다음 끌면 영역 고르기, 그냥 누르면 고르기 풀기 */
  | { kind: "empty"; from: XY; start: XY; view: StageViewState; additive: boolean; armed: boolean; timer: Timer }
  | { kind: "marquee"; start: XY; to: XY; additive: boolean }
  | { kind: "mark"; id: string | null; origin: XY; from: XY; start: XY; moved: boolean };
type Doing<K extends Gesture["kind"]> = Extract<Gesture, { kind: K }>;

const NOTHING: Gesture = { kind: "none" };

function stopTimer(g: Gesture) {
  if (!("timer" in g) || !g.timer) return;
  clearTimeout(g.timer);
  g.timer = null;
}

/** 휘는 점을 옮긴 뒤의 동선. 자리는 직선 위 제자리(가운데 · 1/3 · 2/3)에서 벗어난 만큼으로 적는다 */
function bendTo({ a, b, bend, slot }: CurveHit, anchor: XY): CurveBend {
  const off = (t: number) => {
    const base = lerpPoint(a, b, t);
    return { x: anchor.x - base.x, y: anchor.y - base.y };
  };
  if (!bend || !isTwoPointCurve(bend)) {
    const d = off(0.5);
    return { dx: d.x, dy: d.y };
  }
  if (slot === 0) {
    const d = off(1 / 3);
    return { dx: d.x, dy: d.y, dx2: bend.dx2, dy2: bend.dy2 };
  }
  const d = off(2 / 3);
  return { dx: bend.dx, dy: bend.dy, dx2: d.x, dy2: d.y };
}

/**
 * 평면 무대의 손짓: 사람 고르기 · 끌기, 동선 휘기, 방향 원 돌리기, 마킹 옮기기, 화면 이동 · 확대, 영역 고르기.
 * 한 번 만들어 두고 쓴다. 지금 무대와 부를 함수는 손짓이 왔을 때 물어본다.
 */
export function createStageGestures(layout: () => StageLayout, handlers: () => StageHandlers, overlay: StageOverlay) {
  let now: Gesture = NOTHING;
  const fingers = createOwnTouches(() => ({ w: layout().sizeW, h: layout().sizeH }));

  /** 그대로 누르고 있으면 onLong. 끌기 시작하거나 떼면 타이머를 끈다 */
  const holdFor = (g: Doing<"dancer" | "curve" | "empty">, onLong: () => void) => {
    g.timer = setTimeout(() => {
      g.timer = null;
      if (now === g) onLong();
    }, LONG_PRESS_MS);
  };

  /** 하던 손짓을 끝내고 무엇이었는지 돌려준다. 덧그린 것은 지우고, 끈 것은 끌기를 마친다 */
  const settle = (): Gesture => {
    const g = now;
    now = NOTHING;
    stopTimer(g);
    if (g.kind === "dancer" && g.moved && g.canDrag) handlers().onDragEnd();
    if (g.kind === "curve" && g.moved) handlers().onCurveEnd?.();
    if (g.kind === "mark" && g.moved) handlers().onMoveMarkEnd?.();
    if (g.kind === "ring") {
      overlay.setRingTouch(null);
      layout().facingRing?.onRotate(null, "end");
    }
    if (g.kind === "marquee") overlay.setMarquee(null);
    if (g.kind === "empty" && g.armed) overlay.setArmedAt(null);
    return g;
  };

  /* ───────── 누르기 ───────── */

  /** 사람: 누르는 순간 고르고, 꾹 누르면 메뉴 */
  const pressDancer = (id: string, from: XY, start: XY, page: TouchLike) => {
    const { multiSelectMode: additive, selectedIds: cur, editable } = layout();
    const had = cur.includes(id);
    let ids = cur;
    if (additive) ids = had ? cur.filter((x) => x !== id) : [...cur, id];
    else if (!had) ids = [id];
    handlers().onSelectionChange(ids);

    const g: Doing<"dancer"> = {
      kind: "dancer",
      id,
      ids,
      from,
      start,
      moved: false,
      canDrag: editable && !(additive && had),
      narrowOnTap: !additive && had && cur.length > 1,
      longPressed: false,
      timer: null,
    };
    now = g;
    if (!handlers().onDancerMenu) return;
    holdFor(g, () => {
      g.longPressed = true;
      buzz();
      handlers().onDancerMenu?.(ids.length > 0 ? ids : [id], page.pageX, page.pageY);
    });
  };

  /** 동선의 휘는 점: 끌면 휘고, 꾹 누르면 점 1개 → 점 2개 → 곧게 */
  const pressCurve = (hit: CurveHit, from: XY, start: XY) => {
    const g: Doing<"curve"> = { kind: "curve", hit, from, start, moved: false, longPressed: false, timer: null };
    now = g;
    holdFor(g, () => {
      g.longPressed = true;
      buzz();
      handlers().onCurveLongPress?.(hit.which, hit.dancerId, isTwoPointCurve(hit.bend));
    });
  };

  const pressEmpty = (from: XY, start: XY) => {
    const { view, multiSelectMode: additive } = layout();
    const g: Doing<"empty"> = { kind: "empty", from, start, view: view.get(), additive, armed: false, timer: null };
    now = g;
    holdFor(g, () => {
      g.armed = true;
      overlay.setArmedAt(start);
      buzz();
    });
  };

  /** 손가락 하나로 시작 */
  const press = (touch: TouchLike) => {
    const L = layout();
    now = NOTHING;
    if (L.scale <= 0) return;
    const from = fingers.at(touch);
    const p = toStage(L, from);

    if (L.markMode) {
      const mark = markAt(L, p);
      now = { kind: "mark", id: mark?.id ?? null, origin: mark ? { x: mark.x, y: mark.y } : p, from, start: p, moved: false };
      return;
    }

    // 1) 방향 원 (무대 맨 위에 그려지니 먼저)
    if (onRing(L, p)) {
      const deg = ringAngle(L, p);
      now = { kind: "ring", deg };
      overlay.setRingTouch(p);
      L.facingRing?.onRotate(null, "start");
      L.facingRing?.onRotate(deg, "move");
      return;
    }

    // 2) 사람 · 동선의 휘는 점 중 더 가까운 것 (사람은 넓게 잡으니 가까운 점을 가리지 않게)
    const dancer = dancerAt(L, p);
    const curve = L.editable && handlers().onCurveMove ? curveHandleAt(L, p) : null;
    if (dancer && !(curve && curve.dist < dancer.dist)) return pressDancer(dancer.id, from, p, touch);
    if (curve) return pressCurve(curve.hit, from, p);

    // 3) 거리 눈금 숫자 (강조선 켜고 끄기)
    const pin = distMarkAt(L, p);
    if (pin) now = { kind: "dist", pin };
    else pressEmpty(from, p);
  };

  /* ───────── 두 손가락: 가운데 점의 무대 자리를 붙잡고 확대 · 이동 ───────── */

  const startPinch = ([a, b]: readonly TouchLike[]) => {
    const L = layout();
    if (L.scale <= 0) return;
    const p = fingers.at(a);
    const q = fingers.at(b);
    const view = L.view.get();
    now = { kind: "pinch", anchor: anchorAt(L, view, midOf(p, q)), dist: Math.max(1, distOf(p, q)), zoom: view.zoom };
  };

  const pinch = (g: Doing<"pinch">, [a, b]: readonly TouchLike[]) => {
    const L = layout();
    if (L.baseScale <= 0) return;
    const p = fingers.at(a);
    const q = fingers.at(b);
    L.view.set(viewHolding(L, g.anchor, midOf(p, q), clampStageZoom((g.zoom * distOf(p, q)) / g.dist)));
  };

  /** 손가락이 둘이 되면 핀치, 셋부터는 다 뗄 때까지 쉰다 */
  const toPinch = (touches: readonly TouchLike[]) => {
    settle();
    if (touches.length === 2) startPinch(touches);
    else now = { kind: "pinchDone" };
  };

  /* ───────── 끌기 ───────── */

  /** 처음 끌리기 시작한 순간인지까지 본다. 아직 덜 움직였으면 false */
  const dragging = (g: Doing<"dancer" | "curve" | "mark">, at: XY) => {
    if (!g.moved && distOf(at, g.from) < DRAG_THRESHOLD_PX) return false;
    g.moved = true;
    stopTimer(g);
    return true;
  };

  const drag = (at: XY) => {
    const L = layout();
    if (L.scale <= 0) return;
    const g = now;
    const slide = ({ from, view }: { from: XY; view: StageViewState }) =>
      L.view.set({ ...view, x: view.x + at.x - from.x, y: view.y + at.y - from.y });

    switch (g.kind) {
      case "pan":
        return slide(g);
      case "ring": {
        const p = toStage(L, at);
        overlay.setRingTouch(p);
        const deg = ringAngle(L, p);
        if (deg === g.deg) return;
        g.deg = deg;
        L.facingRing?.onRotate(deg, "move");
        return;
      }
      case "empty": {
        if (distOf(at, g.from) < DRAG_THRESHOLD_PX) return;
        stopTimer(g);
        if (!g.armed) {
          now = { kind: "pan", from: g.from, view: g.view };
          return slide(g);
        }
        overlay.setArmedAt(null);
        const to = toStage(L, at);
        now = { kind: "marquee", start: g.start, to, additive: g.additive };
        overlay.setMarquee({ a: g.start, b: to });
        return;
      }
      case "marquee":
        g.to = toStage(L, at);
        overlay.setMarquee({ a: g.start, b: g.to });
        return;
      case "mark": {
        if (!g.id || !dragging(g, at)) return;
        const p = toStage(L, at);
        handlers().onMoveMark?.(g.id, { x: g.origin.x + p.x - g.start.x, y: g.origin.y + p.y - g.start.y });
        return;
      }
      case "curve": {
        if (g.longPressed || !dragging(g, at)) return;
        const p = toStage(L, at);
        const { which, dancerId, anchor } = g.hit;
        const to = { x: anchor.x + p.x - g.start.x, y: anchor.y + p.y - g.start.y };
        handlers().onCurveMove?.(which, dancerId, bendTo(g.hit, to));
        return;
      }
      case "dancer": {
        // 메뉴를 띄웠으면 끌지 않는다
        if (g.longPressed || !dragging(g, at) || !g.canDrag) return;
        const p = toStage(L, at);
        handlers().onDragMove({ dx: p.x - g.start.x, dy: p.y - g.start.y }, g.id, g.ids);
      }
    }
  };

  /* ───────── 끝 ───────── */

  /** 손을 뗐다. 두 번 불려도 괜찮다 */
  const release = () => {
    const g = settle();
    const { onSelectionChange, onSelectMark, onAddMark } = handlers();
    if (g.kind === "dist") {
      overlay.setDistPin((cur) => (cur?.axis === g.pin.axis && cur.at === g.pin.at ? null : g.pin));
    } else if (g.kind === "empty") {
      // 꾹 누르고 그냥 떼면 아무것도 안 한다
      if (!g.armed && !g.additive) onSelectionChange([]);
    } else if (g.kind === "marquee") {
      const L = layout();
      const inside = dancersInside(L, g.start, g.to);
      onSelectionChange(g.additive ? [...new Set([...L.selectedIds, ...inside])] : inside);
    } else if (g.kind === "mark" && !g.moved) {
      if (g.id) onSelectMark?.(g.id);
      else onAddMark?.(g.start);
    } else if (g.kind === "dancer" && !g.moved && !g.longPressed && g.narrowOnTap) onSelectionChange([g.id]);
  };

  /* ───────── 손가락 (RN) · 마우스 (웹 빌드) ───────── */

  const read = (e: { nativeEvent: unknown }) => e.nativeEvent as TouchEventLike;

  const pan: PanResponderCallbacks = {
    onPanResponderGrant: (e) => {
      const ev = read(e);
      const first = fingers.start(ev);
      const touches = fingers.of(ev);
      now = NOTHING;
      if (touches.length >= 2) startPinch(touches);
      else press(first);
    },
    onPanResponderStart: (e) => {
      const ev = read(e);
      // 무대 밖 버튼 · 막대에 닿은 손가락은 무시
      const added = fingers.join(ev);
      const touches = fingers.of(ev);
      if (touches.length >= 2) toPinch(touches);
      // 무대 밖 손가락이 남아 응답이 이어지는 사이 무대를 새로 눌렀다: 새 누름으로 시작
      else if (added && touches.length === 1 && now.kind === "none") press(touches[0]);
    },
    onPanResponderMove: (e) => {
      const touches = fingers.of(read(e));
      if (touches.length >= 2) {
        if (now.kind === "pinch") pinch(now, touches);
        else if (now.kind !== "pinchDone") toPinch(touches);
      } else if (now.kind === "pinch") now = { kind: "pinchDone" };
      // 움직인 게 무대 밖 손가락뿐이면 무시
      else if (touches.length === 1) drag(fingers.at(touches[0]));
    },
    // 손가락이 하나라도 떨어지면 핀치 끝. 무대 손가락이 다 떨어졌는데 다른 곳에 손가락이 남아 있으면 여기서 끝낸다
    // (RN 네이티브는 화면의 손가락이 모두 떨어져야 Release 를 준다).
    // 화면에 남은 손가락이 없으면 곧바로 Release(뗌) 나 Terminate(취소: 뒤로 스와이프 · 시스템 제스처)가 오니 그쪽에 맡긴다:
    // 취소를 뗌처럼 처리해 고르기를 풀거나 영역 고르기를 확정하지 않게
    onPanResponderEnd: (e) => {
      const ev = read(e);
      if (!fingers.leave(ev)) return;
      if (now.kind === "pinch") now = { kind: "pinchDone" };
      if (fingers.none() && anyTouch(ev)) release();
    },
    onPanResponderRelease: () => {
      fingers.clear();
      release();
    },
    // 응답을 뺏겼다: 눌러서 하는 일은 하지 않는다
    onPanResponderTerminate: () => {
      fingers.clear();
      settle();
    },
  };

  /** 휠로 옮기기 · 확대, 오른쪽 버튼으로 메뉴 */
  const mouse: StageMouse = {
    panBy: (dx, dy) => {
      const { view } = layout();
      const v = view.get();
      view.set({ ...v, x: v.x + dx, y: v.y + dy });
    },
    zoomAt: (factor, x, y) => {
      const L = layout();
      const v = L.view.get();
      const zoom = clampStageZoom(v.zoom * factor);
      if (L.baseScale <= 0 || zoom === v.zoom) return;
      L.view.set(viewHolding(L, anchorAt(L, v, { x, y }), { x, y }, zoom));
    },
    context: (x, y, pageX, pageY) => {
      const L = layout();
      const { onStageMenu, onDancerMenu, onSelectionChange } = handlers();
      if (L.markMode) return;
      const p = toStage(L, { x, y });
      const hit = dancerAt(L, p);
      if (!hit) return onStageMenu?.(p, pageX, pageY);
      if (!onDancerMenu) return;
      const had = L.selectedIds.includes(hit.id);
      const ids = had ? L.selectedIds : [hit.id];
      if (!had) onSelectionChange(ids);
      onDancerMenu(ids, pageX, pageY);
    },
  };

  /** 화면을 떠날 때 남은 꾹 누르기 타이머를 치운다 */
  const dispose = () => stopTimer(now);

  return { pan, mouse, dispose };
}
