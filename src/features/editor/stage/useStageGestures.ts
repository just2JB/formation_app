import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { PanResponder, Platform, type GestureResponderEvent, type View } from "react-native";
import { useLatest } from "@/lib/hooks/useLatest";
import { DANCER_RADIUS, curveAnchors, distanceMarks, isTwoPointCurve } from "@/model/formationModel";
import type { StageFrames } from "@/model/stageFrames";
import type { CurveBend, Curves, Dancer, Point, Positions, StageMark, StageSpec, XY } from "@/model/types";
import { useStageMouse } from "../ui/pointerInput";
import { PAD, PATH_TRIM, lerpPoint } from "./geometry";
import { clampStageZoom, type StageViewState, type StageViewStore } from "./stageView";
import type { CurveWhich, DistPin, DistanceMarks, FacingRing, StageShapeResult } from "./types";

/** 웹 FormationStage.jsx 그대로: 이만큼 움직여야 끌기, 이만큼 누르고 있으면 꾹 누르기 */
const DRAG_THRESHOLD_PX = 4;
const LONG_PRESS_MS = 500;
/** 방향 원 잡는 곳: 둘레 띠 폭(0.45) · 손잡이 반지름 (웹 .fmFacingRing__hit) */
const RING_BAND_HIT = 0.225;
const RING_KNOB_HIT = 0.3;

type TouchLike = { pageX: number; pageY: number; identifier?: unknown; locationX?: number; locationY?: number };
type TouchEventLike = TouchLike & {
  touches?: readonly TouchLike[];
  changedTouches?: readonly TouchLike[];
  targetTouches?: readonly TouchLike[];
};

/** 손짓을 풀이하는 데 쓰는 지금 무대 */
export type StageLayout = {
  /** 지금 1m 의 화면 px · 확대하지 않았을 때 */
  scale: number;
  baseScale: number;
  offX: number;
  offY: number;
  vbX0: number;
  vbY0: number;
  viewW: number;
  viewH: number;
  sizeW: number;
  sizeH: number;
  flipX: boolean;
  flipped: boolean;
  frames: StageFrames;
  ghost: Positions | null;
  curves: Curves | null;
  nextGhost: Positions | null;
  nextFrom: Positions | null;
  nextCurves: Curves | null;
  stage: StageSpec;
  shape: StageShapeResult;
  editable: boolean;
  selectable: boolean;
  multiSelectMode: boolean;
  markMode: boolean;
  selectedIds: string[];
  dancers: Dancer[];
  /** 방향 원의 가운데 · 반지름 */
  ring: { c: XY; radius: number } | null;
  facingRing: FacingRing | null;
  view: StageViewStore;
};

export type StageHandlers = {
  /** 고른 사람이 바뀔 때 (누르기 · 영역 고르기 · 빈 곳 누르기) */
  onSelectionChange: (ids: string[]) => void;
  /** 끄는 중 (아직 기록하지 않는 위치): 잡은 자리 + 같은 이동량. grabbedId = 손가락으로 잡은 사람 (웹 onDrag({dx,dy}, grabbedId, ids)) */
  onDragMove: (moves: Positions, grabbedId: string) => void;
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

type CurveHit = {
  which: CurveWhich;
  dancerId: string;
  slot: 0 | 1;
  twoPoint: boolean;
  a: Point;
  b: Point;
  anchor: XY;
  bend: CurveBend | null;
  /** 누른 점에서 조절점까지 거리 */
  dist: number;
};

type Timer = ReturnType<typeof setTimeout> | null;
type GestureState =
  | { kind: "none" }
  /** 핀치 중 손가락 하나가 떨어짐: 나머지를 뗄 때까지 아무것도 안 한다 (웹 그대로) */
  | { kind: "pinchDone" }
  | { kind: "pinch"; anchorU: XY; startDist: number; startZoom: number }
  | { kind: "pan"; startLocal: XY; startView: StageViewState }
  | { kind: "dist"; pin: { axis: "x" | "y"; at: number } }
  /** deg: 지금 보낸 방향 (45° 칸이 바뀔 때만 다시 보낸다) */
  | { kind: "ring"; deg: number }
  | {
      kind: "dancer";
      dancerId: string;
      ids: string[];
      startLocal: XY;
      /** 누른 자리 (저장 좌표). 끄는 동안 무대 크기가 바뀌어도 손가락 아래에 있도록 무대 좌표로 뺀다 */
      startStage: XY;
      moved: boolean;
      canDrag: boolean;
      narrowOnTap: boolean;
      longPressed: boolean;
      timer: Timer;
    }
  | {
      kind: "curve";
      which: CurveWhich;
      dancerId: string;
      slot: 0 | 1;
      twoPoint: boolean;
      a: Point;
      b: Point;
      startAnchor: XY;
      origBend: CurveBend | null;
      startLocal: XY;
      startStage: XY;
      moved: boolean;
      longPressed: boolean;
      timer: Timer;
    }
  /** 빈 곳: 끌면 화면 이동, 꾹 누른 다음 끌면 영역 고르기, 그냥 누르면 고르기 풀기 */
  | {
      kind: "empty";
      startLocal: XY;
      startStage: XY;
      startView: StageViewState;
      additive: boolean;
      armed: boolean;
      timer: Timer;
    }
  | { kind: "marquee"; startStage: XY; current: XY; additive: boolean }
  | {
      kind: "mark";
      markId: string | null;
      startLocal: XY;
      startPoint: XY;
      origin: XY;
      moved: boolean;
    };

/** 웹 navigator.vibrate(12) 자리: 가벼운 진동 한 번 */
function buzz() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/**
 * 평면 무대의 손짓: 사람 고르기 · 끌기, 동선 휘기, 방향 원 돌리기, 마킹 옮기기, 화면 이동 · 확대, 영역 고르기.
 * 손짓하는 동안 무대에 덧그릴 것(영역 상자 · 준비 표시 · 방향 원을 잡은 자리 · 거리 강조선)도 여기서 들고 있다.
 */
export function useStageGestures(layout: StageLayout, handlers: StageHandlers) {
  const [distPin, setDistPin] = useState<DistPin>(null);
  // 영역 고르기 상자 (저장 좌표 두 꼭짓점) · 꾹 눌러 영역 고르기가 준비된 자리 (웹 marquee · armedAt)
  const [marquee, setMarquee] = useState<{ a: XY; b: XY } | null>(null);
  const [armedAt, setArmedAt] = useState<XY | null>(null);
  // 방향 원을 잡고 있는 손가락 자리 (저장 좌표, 가운데에서 선을 이어 잡힌 걸 보여 준다)
  const [ringTouch, setRingTouch] = useState<XY | null>(null);
  const layoutRef = useLatest(layout);
  const handlersRef = useLatest(handlers);

  const state = useRef<GestureState>({ kind: "none" });
  /** 이번 제스처의 무대 왼쪽 위 화면 자리 (pageX/Y → 무대 안 px) */
  const originRef = useRef<XY>({ x: 0, y: 0 });
  const baseRef = useRef<Record<string, Point> | null>(null);

  /** 무대 안 화면 위치(px) → 저장 무대 좌표 */
  const toStage = (lx: number, ly: number) => {
    const L = layoutRef.current;
    const vx = (lx - L.offX) / L.scale + L.vbX0 - PAD;
    const vy = (ly - L.offY) / L.scale + L.vbY0 - PAD;
    return {
      x: L.flipX ? L.stage.width - vx : vx,
      y: L.flipped ? L.stage.depth - vy : vy,
    };
  };

  const localOf = (t: TouchLike): XY => ({ x: t.pageX - originRef.current.x, y: t.pageY - originRef.current.y });

  /* 무대에서 시작한 손가락만 센다 (웹 handlePointerDownCapture: svg 에서 내려간 포인터만 touchesRef 에).
   * RN 은 응답자에게 화면 전체 손가락(touches)을 주므로, 다른 곳에 닿은 손가락 · 쉬고 있는 엄지를 빼야
   * 한 손으로 끄는 중에 다른 손이 버튼을 눌러도 핀치로 바뀌지 않는다. */
  const ownRef = useRef<Set<unknown>>(new Set());
  const insideStage = (t: TouchLike) => {
    const o = originRef.current;
    const L = layoutRef.current;
    return t.pageX >= o.x && t.pageX <= o.x + L.sizeW && t.pageY >= o.y && t.pageY <= o.y + L.sizeH;
  };
  const changedOf = (ne: TouchEventLike): readonly TouchLike[] =>
    ne.changedTouches && ne.changedTouches.length > 0 ? ne.changedTouches : [ne];
  const ownTouches = (ne: TouchEventLike): TouchLike[] =>
    (ne.touches ?? []).filter((t) => ownRef.current.has(t.identifier));
  /** 이 뷰를 누른 새 손가락만. iOS 는 같은 순간 다른 뷰에 닿은 손가락도 changedTouches 에 섞어 주므로
   *  targetTouches(이 뷰에 닿은 손가락)와 겹치는 것만 쓴다. 그 밖(웹 · 안드로이드)은 changedTouches 그대로 */
  const grantTouches = (ne: TouchEventLike): readonly TouchLike[] => {
    const changed = changedOf(ne);
    if (Platform.OS !== "ios" || !ne.targetTouches || ne.targetTouches.length === 0) return changed;
    const onMe = new Set(ne.targetTouches.map((t) => t.identifier));
    const mine = changed.filter((t) => onMe.has(t.identifier));
    return mine.length > 0 ? mine : changed;
  };

  /** 손가락으로 누르기 쉽게 웹(1.6R)보다 넓게 잡는다. 더 가까운 동선 조절점이 있으면 그쪽이 먼저 (beginSingle) */
  const hitTestDancer = (p: XY): { id: string; dist: number } | null => {
    let best: string | null = null;
    let bestD = DANCER_RADIUS * 2.2;
    for (const [id, q] of Object.entries(layoutRef.current.frames.get().positions)) {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
    return best ? { id: best, dist: bestD } : null;
  };

  const hitTestMark = (p: XY) => {
    const marks = layoutRef.current.stage.marks ?? [];
    let best: StageMark | null = null;
    let bestD = 0.7;
    for (const m of marks) {
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    return best;
  };

  const hitTestDistMark = (p: XY): { axis: "x" | "y"; at: number } | null => {
    const L = layoutRef.current;
    const marksAt = distanceMarks(L.stage) as DistanceMarks;
    const thrust = L.shape.thrust;
    const frontAt = (x: number) =>
      thrust && x >= thrust.x - 1e-6 && x <= thrust.x + thrust.width + 1e-6 ? L.stage.depth + thrust.depth : L.stage.depth;
    let best: { axis: "x" | "y"; at: number } | null = null;
    let bestD = 0.42;
    for (const m of marksAt.xs) {
      const d = Math.hypot(p.x - m.x, p.y - (frontAt(m.x) + 0.26));
      if (d < bestD) {
        bestD = d;
        best = { axis: "x", at: m.x };
      }
    }
    for (const m of marksAt.ys) {
      const d = Math.hypot(p.x - -0.26, p.y - m.y);
      if (d < bestD) {
        bestD = d;
        best = { axis: "y", at: m.y };
      }
    }
    return best;
  };

  const hitTestCurveHandle = (p: XY): CurveHit | null => {
    const L = layoutRef.current;
    if (!L.editable || !handlersRef.current.onCurveMove) return null;
    let best: CurveHit | null = null;
    let bestD = 0.45;

    const scan = (
      which: CurveWhich,
      fromMap: Positions | null | undefined,
      toMap: Positions | null | undefined,
      curveMap: Record<string, CurveBend> | null | undefined,
    ) => {
      if (!fromMap || !toMap) return;
      for (const [id, bPt] of Object.entries(toMap)) {
        const aPt = fromMap[id];
        if (!aPt || !bPt || Math.hypot(aPt.x - bPt.x, aPt.y - bPt.y) <= PATH_TRIM * 2) continue;
        const bend = curveMap?.[id] ?? null;
        const anchors = curveAnchors(aPt, bPt, bend) as XY[];
        const two = isTwoPointCurve(bend);
        for (let idx = 0; idx < anchors.length; idx += 1) {
          const anchor = anchors[idx];
          const d = Math.hypot(anchor.x - p.x, anchor.y - p.y);
          if (d < bestD) {
            bestD = d;
            best = {
              which,
              dancerId: id,
              slot: (idx === 1 ? 1 : 0) as 0 | 1,
              twoPoint: two,
              a: aPt,
              b: bPt,
              anchor,
              bend,
              dist: d,
            };
          }
        }
      }
    };

    const { positions } = L.frames.get();
    scan("prev", L.ghost, positions, L.curves);
    if (!L.nextFrom) scan("next", positions, L.nextGhost, L.nextCurves);
    return best;
  };

  /** 방향 원: 손잡이(반지름 0.3) 또는 둘레 띠(폭 0.45)를 잡았는지 (저장 좌표) */
  const hitTestRing = (p: XY) => {
    const L = layoutRef.current;
    if (!L.ring || !L.facingRing) return false;
    const { c, radius } = L.ring;
    const a = ((L.facingRing.facing ?? 0) * Math.PI) / 180;
    const knob = { x: c.x + Math.sin(a) * radius, y: c.y + Math.cos(a) * radius };
    if (Math.hypot(p.x - knob.x, p.y - knob.y) <= RING_KNOB_HIT) return true;
    return Math.abs(Math.hypot(p.x - c.x, p.y - c.y) - radius) <= RING_BAND_HIT;
  };

  /** 원 가운데 → 손가락 방향 (0 = 관객 쪽, 45° 단위) */
  const ringAngle = (p: XY) => {
    const R = layoutRef.current.ring;
    if (!R) return 0;
    const deg = (Math.atan2(p.x - R.c.x, p.y - R.c.y) * 180) / Math.PI;
    return (((Math.round(deg / 45) * 45) % 360) + 360) % 360;
  };

  const clearTimer = (s: GestureState) => {
    if ("timer" in s && s.timer) {
      clearTimeout(s.timer);
      s.timer = null;
    }
  };

  /** 진행 중인 고르기 · 끌기를 멈춘다 (두 번째 손가락이 닿았을 때 · 응답을 뺏겼을 때) */
  const abortGesture = () => {
    const s = state.current;
    clearTimer(s);
    if (s.kind === "dancer" && s.moved && s.canDrag) handlersRef.current.onDragEnd();
    if (s.kind === "curve" && s.moved) handlersRef.current.onCurveEnd?.();
    if (s.kind === "mark" && s.moved) handlersRef.current.onMoveMarkEnd?.();
    if (s.kind === "ring") {
      setRingTouch(null);
      layoutRef.current.facingRing?.onRotate(null, "end");
    }
    if (s.kind === "marquee") setMarquee(null);
    if (s.kind === "empty" && s.armed) setArmedAt(null);
    baseRef.current = null;
    state.current = { kind: "none" };
  };

  /** 두 손가락: 가운데 점의 무대 자리를 붙잡고 확대 · 이동 (웹 startPinch 그대로) */
  const startPinch = (touches: readonly TouchLike[]) => {
    const L = layoutRef.current;
    if (L.scale <= 0) return;
    const p0 = localOf(touches[0]);
    const p1 = localOf(touches[1]);
    const mid = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
    state.current = {
      kind: "pinch",
      anchorU: { x: (mid.x - L.offX) / L.scale, y: (mid.y - L.offY) / L.scale },
      startDist: Math.max(1, Math.hypot(p0.x - p1.x, p0.y - p1.y)),
      startZoom: L.view.get().zoom,
    };
  };

  const updatePinch = (touches: readonly TouchLike[]) => {
    const s = state.current;
    const L = layoutRef.current;
    if (s.kind !== "pinch" || L.baseScale <= 0) return;
    const p0 = localOf(touches[0]);
    const p1 = localOf(touches[1]);
    const mid = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
    const dist = Math.hypot(p0.x - p1.x, p0.y - p1.y);
    const zoom = clampStageZoom((s.startZoom * dist) / s.startDist);
    const sc = L.baseScale * zoom;
    L.view.set({
      zoom,
      x: mid.x - s.anchorU.x * sc - (L.sizeW - L.viewW * sc) / 2,
      y: mid.y - s.anchorU.y * sc - (L.sizeH - L.viewH * sc) / 2,
    });
  };

  /** 사람 누르기: 웹 handleDancerPointerDown 그대로 (누르는 순간 고르고, 꾹 누르면 메뉴) */
  const pressDancer = (dancerId: string, local: XY, page: XY, p: XY) => {
    const L = layoutRef.current;
    const additive = L.multiSelectMode;
    const cur = L.selectedIds;
    const had = cur.includes(dancerId);
    let next = cur;
    let toggledOff = false;
    if (additive) {
      if (had) {
        next = cur.filter((x) => x !== dancerId);
        toggledOff = true;
      } else {
        next = [...cur, dancerId];
      }
    } else if (!had) {
      next = [dancerId];
    }
    handlersRef.current.onSelectionChange(next);

    const g: GestureState = {
      kind: "dancer",
      dancerId,
      ids: next,
      startLocal: local,
      startStage: p,
      moved: false,
      canDrag: L.editable && !toggledOff,
      // 여러 명이 선택된 상태에서 한 명을 그냥 누르면(끌지 않으면) 그 사람만 남긴다
      narrowOnTap: !additive && had && cur.length > 1,
      longPressed: false,
      timer: null,
    };
    if (handlersRef.current.onDancerMenu) {
      g.timer = setTimeout(() => {
        g.timer = null;
        if (state.current !== g || g.moved) return;
        g.longPressed = true;
        buzz();
        handlersRef.current.onDancerMenu?.(g.ids.length > 0 ? g.ids : [dancerId], page.x, page.y);
      }, LONG_PRESS_MS);
    }
    state.current = g;
  };

  /** 손가락 하나로 시작 */
  const beginSingle = (local: XY, page: XY) => {
    const L = layoutRef.current;
    if (L.scale <= 0) {
      state.current = { kind: "none" };
      return;
    }
    const p = toStage(local.x, local.y);

    if (L.markMode) {
      const hit = hitTestMark(p);
      state.current = {
        kind: "mark",
        markId: hit?.id ?? null,
        startLocal: local,
        startPoint: p,
        origin: hit ? { x: hit.x, y: hit.y } : p,
        moved: false,
      };
      return;
    }

    // 1) 방향 원 (무대 맨 위에 그려지니 먼저)
    if (hitTestRing(p)) {
      const deg = ringAngle(p);
      state.current = { kind: "ring", deg };
      setRingTouch(p);
      const fr = L.facingRing;
      fr?.onRotate(null, "start");
      fr?.onRotate(deg, "move");
      return;
    }

    // 2) 댄서 · 3) 동선 곡선 조절점: 웹은 사람 히트 원(1.6R)이 작아 가까운 조절점도 잡힌다.
    //    여기선 사람을 넓게 잡으니, 조절점이 사람보다 더 가까우면 조절점을 먼저
    const dancerHit = L.selectable ? hitTestDancer(p) : null;
    const curveHit = hitTestCurveHandle(p);
    if (dancerHit && !(curveHit && curveHit.dist < dancerHit.dist)) {
      pressDancer(dancerHit.id, local, page, p);
      return;
    }

    // 끌면 휘고, 꾹 누르면 점 1개 → 점 2개 → 곧게
    if (curveHit) {
      const g: GestureState = {
        kind: "curve",
        which: curveHit.which,
        dancerId: curveHit.dancerId,
        slot: curveHit.slot,
        twoPoint: curveHit.twoPoint,
        a: curveHit.a,
        b: curveHit.b,
        startAnchor: curveHit.anchor,
        origBend: curveHit.bend,
        startLocal: local,
        startStage: p,
        moved: false,
        longPressed: false,
        timer: null,
      };
      g.timer = setTimeout(() => {
        g.timer = null;
        if (state.current !== g || g.moved) return;
        g.longPressed = true;
        buzz();
        handlersRef.current.onCurveLongPress?.(g.which, g.dancerId, g.twoPoint);
      }, LONG_PRESS_MS);
      state.current = g;
      return;
    }

    // 4) 거리 눈금 숫자 탭 (강조선 토글)
    const distHit = hitTestDistMark(p);
    if (distHit) {
      state.current = { kind: "dist", pin: distHit };
      return;
    }

    // 5) 빈 곳: 끌기 = 화면 이동, 꾹 누른 다음 끌기 = 영역 고르기
    const g: GestureState = {
      kind: "empty",
      startLocal: local,
      startStage: p,
      startView: L.view.get(),
      additive: L.multiSelectMode,
      armed: false,
      timer: null,
    };
    if (L.selectable) {
      g.timer = setTimeout(() => {
        g.timer = null;
        if (state.current !== g) return;
        g.armed = true;
        setArmedAt(g.startStage);
        buzz();
      }, LONG_PRESS_MS);
    }
    state.current = g;
  };

  /** 누름 끝 (웹 finishGesture): 탭 · 끌기 · 영역 고르기를 마무리. 두 번 불려도 괜찮다 (끝나면 none) */
  const finishGesture = () => {
    const s = state.current;
    clearTimer(s);
    state.current = { kind: "none" };
    baseRef.current = null;

    if (s.kind === "dist") {
      setDistPin((cur) => (cur && cur.axis === s.pin.axis && cur.at === s.pin.at ? null : s.pin));
      return;
    }

    if (s.kind === "ring") {
      setRingTouch(null);
      layoutRef.current.facingRing?.onRotate(null, "end");
      return;
    }

    if (s.kind === "empty") {
      if (s.armed) {
        // 꾹 누르고 그냥 떼면 아무것도 안 한다
        setArmedAt(null);
        return;
      }
      if (!s.additive) handlersRef.current.onSelectionChange([]);
      return;
    }

    if (s.kind === "marquee") {
      setMarquee(null);
      const L = layoutRef.current;
      const x0 = Math.min(s.startStage.x, s.current.x);
      const x1 = Math.max(s.startStage.x, s.current.x);
      const y0 = Math.min(s.startStage.y, s.current.y);
      const y1 = Math.max(s.startStage.y, s.current.y);
      const { positions } = L.frames.get();
      const inside = L.dancers
        .filter((d) => {
          const q = positions[d.id];
          return q && q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
        })
        .map((d) => d.id);
      const next = s.additive ? [...L.selectedIds, ...inside.filter((id) => !L.selectedIds.includes(id))] : inside;
      handlersRef.current.onSelectionChange(next);
      return;
    }

    if (s.kind === "mark") {
      if (s.moved) {
        handlersRef.current.onMoveMarkEnd?.();
      } else if (s.markId) {
        handlersRef.current.onSelectMark?.(s.markId);
      } else {
        handlersRef.current.onAddMark?.(s.startPoint);
      }
      return;
    }

    if (s.kind === "curve") {
      if (s.moved) handlersRef.current.onCurveEnd?.();
      return;
    }

    if (s.kind === "dancer") {
      if (s.longPressed) return;
      if (s.moved && s.canDrag) handlersRef.current.onDragEnd();
      else if (!s.moved && s.narrowOnTap) handlersRef.current.onSelectionChange([s.dancerId]);
    }
  };

  // 웹 빌드의 마우스: 휠로 옮기기 · 확대, 오른쪽 버튼으로 메뉴 (웹 onWheel · onContextMenu)
  const touchRef = useRef<ComponentRef<typeof View>>(null);
  useStageMouse(touchRef, {
    panBy: (dx, dy) => {
      const v = layout.view.get();
      layout.view.set({ ...v, x: v.x + dx, y: v.y + dy });
    },
    zoomAt: (factor, x, y) => {
      const L = layoutRef.current;
      const v = layout.view.get();
      const zoom = clampStageZoom(v.zoom * factor);
      const from = L.baseScale * v.zoom;
      const to = L.baseScale * zoom;
      if (from <= 0 || zoom === v.zoom) return;
      const ux = (x - v.x - (L.sizeW - L.viewW * from) / 2) / from;
      const uy = (y - v.y - (L.sizeH - L.viewH * from) / 2) / from;
      layout.view.set({ zoom, x: x - ux * to - (L.sizeW - L.viewW * to) / 2, y: y - uy * to - (L.sizeH - L.viewH * to) / 2 });
    },
    context: (x, y, pageX, pageY) => {
      if (layout.markMode) return;
      const p = toStage(x, y);
      const hit = layout.selectable ? hitTestDancer(p) : null;
      if (!hit) return handlers.onStageMenu?.(p, pageX, pageY);
      if (!handlers.onDancerMenu) return;
      const { selectedIds } = layout;
      const ids = selectedIds.includes(hit.id) ? selectedIds : [hit.id];
      if (ids !== selectedIds) handlers.onSelectionChange(ids);
      handlers.onDancerMenu(ids, pageX, pageY);
    },
  });

  // 한 번만 만든다 (useRef(PanResponder.create(...)) 는 그릴 때마다 새로 만들어 버림).
  // 만들 때는 ref 를 읽지 않고 손짓이 왔을 때만 읽는다
  // eslint-disable-next-line react-hooks/refs
  const [responder] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e: GestureResponderEvent) => {
        const ne = e.nativeEvent as unknown as TouchEventLike & { locationX: number; locationY: number };
        // 이 누름을 시작한 손가락(들)만 무대 손가락 (먼저 다른 곳에 닿아 있던 손가락 · 같은 순간 다른 뷰에 닿은 손가락은 뺀다)
        const mine = grantTouches(ne);
        const first = mine[0] ?? ne;
        const lx = typeof first.locationX === "number" ? first.locationX : ne.locationX;
        const ly = typeof first.locationY === "number" ? first.locationY : ne.locationY;
        originRef.current = { x: first.pageX - lx, y: first.pageY - ly };
        baseRef.current = null;
        ownRef.current = new Set(mine.map((t) => t.identifier));
        const touches = ownTouches(ne);
        if (touches.length >= 2) {
          state.current = { kind: "none" };
          startPinch(touches);
          return;
        }
        beginSingle(localOf(first), { x: first.pageX, y: first.pageY });
      },
      // 손가락이 더 닿으면: 하던 일을 멈추고 핀치 (두 손가락이 될 때마다 지금 화면에서 다시 잡는다).
      // 세 번째 손가락이 닿으면 핀치는 끝 (웹: 두 손가락일 때만 startPinch)
      onPanResponderStart: (e: GestureResponderEvent) => {
        const ne = e.nativeEvent as unknown as TouchEventLike;
        // 새로 닿은 손가락이 무대 안이면 무대 손가락으로 (무대 밖 버튼 · 막대에 닿은 손가락은 무시)
        let added: TouchLike | null = null;
        for (const t of changedOf(ne)) {
          if (ownRef.current.has(t.identifier) || !insideStage(t)) continue;
          ownRef.current.add(t.identifier);
          added = t;
        }
        const touches = ownTouches(ne);
        if (touches.length < 2) {
          // 무대 밖 손가락이 남아 응답이 이어지는 사이 무대를 새로 눌렀다: 새 누름으로 시작 (웹은 포인터마다 따로)
          if (added && touches.length === 1 && state.current.kind === "none") {
            beginSingle(localOf(touches[0]), { x: touches[0].pageX, y: touches[0].pageY });
          }
          return;
        }
        const kind = state.current.kind;
        if (kind !== "pinch" && kind !== "pinchDone") abortGesture();
        if (touches.length === 2) startPinch(touches);
        else state.current = { kind: "pinchDone" };
      },
      // 손가락이 하나라도 떨어지면 핀치 끝. 남은 손가락은 뗄 때까지 아무것도 안 한다 (웹 finishGesture 그대로).
      // 무대 손가락이 다 떨어졌는데 다른 곳에 손가락이 남아 있으면 여기서 끝낸다
      // (RN 0.88 네이티브는 화면의 손가락이 모두 떨어져야 Release 를 준다).
      // 화면에 남은 손가락이 없으면 같은 차례에 Release(뗌) 나 Terminate(취소: 뒤로 스와이프 · 시스템 제스처)가
      // 곧바로 오니 그쪽에 맡긴다 — 취소를 뗌처럼 처리해 고르기를 풀거나 영역 고르기를 확정하지 않게 (웹 cancelled)
      onPanResponderEnd: (e: GestureResponderEvent) => {
        const ne = e.nativeEvent as unknown as TouchEventLike;
        let ownLifted = false;
        for (const t of changedOf(ne)) if (ownRef.current.delete(t.identifier)) ownLifted = true;
        if (!ownLifted) return;
        if (state.current.kind === "pinch") state.current = { kind: "pinchDone" };
        if (ownRef.current.size === 0 && (ne.touches?.length ?? 0) > 0) finishGesture();
      },
      onPanResponderMove: (e: GestureResponderEvent) => {
        const ne = e.nativeEvent;
        const touches = ownTouches(ne as unknown as TouchEventLike);
        const s = state.current;
        if (touches.length >= 2) {
          if (s.kind === "pinch") updatePinch(touches);
          else if (s.kind !== "pinchDone") {
            abortGesture();
            if (touches.length === 2) startPinch(touches);
            else state.current = { kind: "pinchDone" };
          }
          return;
        }
        if (s.kind === "pinch") {
          state.current = { kind: "pinchDone" };
          return;
        }
        if (s.kind === "none" || s.kind === "pinchDone" || s.kind === "dist") return;
        // 움직인 게 무대 밖 손가락뿐이면 무시
        if (touches.length === 0) return;

        const L = layoutRef.current;
        if (L.scale <= 0) return;
        const local = localOf(touches[0]);
        const dxPx = "startLocal" in s ? local.x - s.startLocal.x : 0;
        const dyPx = "startLocal" in s ? local.y - s.startLocal.y : 0;
        const far = Math.hypot(dxPx, dyPx) >= DRAG_THRESHOLD_PX;

        if (s.kind === "pan") {
          L.view.set({ ...s.startView, x: s.startView.x + dxPx, y: s.startView.y + dyPx });
          return;
        }

        if (s.kind === "ring") {
          const p = toStage(local.x, local.y);
          setRingTouch(p);
          const deg = ringAngle(p);
          if (deg !== s.deg) {
            s.deg = deg;
            L.facingRing?.onRotate(deg, "move");
          }
          return;
        }

        if (s.kind === "empty") {
          if (!far) return;
          clearTimer(s);
          if (s.armed) {
            setArmedAt(null);
            const cur = toStage(local.x, local.y);
            state.current = { kind: "marquee", startStage: s.startStage, current: cur, additive: s.additive };
            setMarquee({ a: s.startStage, b: cur });
          } else {
            state.current = { kind: "pan", startLocal: s.startLocal, startView: s.startView };
            L.view.set({ ...s.startView, x: s.startView.x + dxPx, y: s.startView.y + dyPx });
          }
          return;
        }

        if (s.kind === "marquee") {
          const cur = toStage(local.x, local.y);
          s.current = cur;
          setMarquee({ a: s.startStage, b: cur });
          return;
        }

        // 저장 좌표 차이 (웹 point - startPoint 그대로): 끄는 중 무대 크기 · 자리가 바뀌어도 손가락 아래에
        const cur = toStage(local.x, local.y);

        if (s.kind === "mark") {
          if (!s.markId) return;
          if (!s.moved && !far) return;
          s.moved = true;
          handlersRef.current.onMoveMark?.(s.markId, {
            x: s.origin.x + cur.x - s.startPoint.x,
            y: s.origin.y + cur.y - s.startPoint.y,
          });
          return;
        }
        const dx = "startStage" in s ? cur.x - s.startStage.x : 0;
        const dy = "startStage" in s ? cur.y - s.startStage.y : 0;

        if (s.kind === "curve") {
          if (s.longPressed) return;
          if (!s.moved) {
            if (!far) return;
            s.moved = true;
            clearTimer(s);
          }
          const nextAnchor = { x: s.startAnchor.x + dx, y: s.startAnchor.y + dy };
          if (s.twoPoint && s.origBend) {
            const s1 = lerpPoint(s.a, s.b, 1 / 3);
            const s2 = lerpPoint(s.a, s.b, 2 / 3);
            const nextBend: CurveBend =
              s.slot === 0
                ? {
                    dx: nextAnchor.x - s1.x,
                    dy: nextAnchor.y - s1.y,
                    dx2: s.origBend.dx2,
                    dy2: s.origBend.dy2,
                  }
                : {
                    dx: s.origBend.dx,
                    dy: s.origBend.dy,
                    dx2: nextAnchor.x - s2.x,
                    dy2: nextAnchor.y - s2.y,
                  };
            handlersRef.current.onCurveMove?.(s.which, s.dancerId, nextBend);
          } else {
            const mid = lerpPoint(s.a, s.b, 0.5);
            handlersRef.current.onCurveMove?.(s.which, s.dancerId, { dx: nextAnchor.x - mid.x, dy: nextAnchor.y - mid.y });
          }
          return;
        }

        if (s.kind === "dancer") {
          if (s.longPressed) return; // 메뉴를 띄웠으면 끌지 않는다
          if (!s.moved) {
            if (!far) return;
            s.moved = true;
            clearTimer(s);
          }
          if (!s.canDrag) return;
          const { positions } = L.frames.get();
          const base = baseRef.current ?? Object.fromEntries(s.ids.filter((id) => positions[id]).map((id) => [id, { ...positions[id] }]));
          baseRef.current = base;
          const moves: Positions = {};
          for (const id of s.ids) {
            const o = base[id];
            if (o) moves[id] = { ...o, x: o.x + dx, y: o.y + dy };
          }
          handlersRef.current.onDragMove(moves, s.dancerId);
        }
      },
      onPanResponderRelease: () => {
        ownRef.current.clear();
        finishGesture();
      },
      onPanResponderTerminate: () => {
        ownRef.current.clear();
        abortGesture();
      },
    }),
  );

  // 화면을 떠날 때 남은 꾹 누르기 타이머를 치운다
  useEffect(
    () => () => {
      clearTimer(state.current);
    },
    [],
  );

  return { touchRef, panHandlers: responder.panHandlers, distPin, marquee, armedAt, ringTouch };
}
