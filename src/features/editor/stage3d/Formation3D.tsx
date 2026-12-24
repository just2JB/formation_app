import * as Haptics from "expo-haptics";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AppState,
  PanResponder,
  PixelRatio,
  Platform,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type ViewStyle,
} from "react-native";
import type { Texture } from "three";
import { useLatest } from "@/lib/hooks/useLatest";
import { colors } from "@/lib/theme";
import { isTwoPointCurve } from "@/model/formationModel";
import { snapFacing } from "@/model/stage3d";
import type { StageFrames } from "@/model/stageFrames";
import type { CurveBend, Dancer, Point, StageSpec } from "@/model/types";
import { placePanel } from "../stage/placePanel";
import type { CurveWhich, FacingRing } from "../stage/types";
import { useFlash, type Flash } from "../stage/useStageFrame";
import type { AtlasMap } from "./crowd";
import { GLSurface } from "./GLSurface";
import { StageScene, stageTexts, type GLContext, type Handle } from "./scene";
import { TextAtlas } from "./TextAtlas";

/**
 * 3D 보기: 무대 위 인원을 사람 모양으로 세워 본다 (끌어서 돌려 보기, 두 손가락으로 확대 · 이동).
 * 웹 Formation3D.jsx 와 같은 약속. 무대를 돌려 봐도 3D 는 늘 앞(관객 쪽)에서 본다.
 */
export type Formation3DProps = {
  stage: StageSpec;
  dancers: Dancer[];
  /** 보일 자리. 재생 · 이동 중에는 화면을 다시 그리지 않고 장면에 바로 넣는다 */
  frames: StageFrames;
  selectedIds: string[];
  /** 사람(또는 빈 곳 = null)을 눌렀을 때. additive: 더하기 · 빼기 */
  onSelect: (id: string | null, additive: boolean) => void;
  ghost?: Record<string, Point> | null;
  curves?: Record<string, CurveBend> | null;
  nextGhost?: Record<string, Point> | null;
  nextFrom?: Record<string, Point> | null;
  nextCurves?: Record<string, CurveBend> | null;
  facingRing?: FacingRing | null;
  facingPanel?: ReactNode;
  /** 사람 끌어 옮기기 (평면 무대와 같은 약속). 없으면 못 옮긴다 */
  onDragMove?: (moves: Record<string, Point>, grabbedId: string) => void;
  onDragEnd?: () => void;
  /** 빈 곳을 꾹 누른 다음 끌어서 고른 사람들 */
  onSelectArea?: (ids: string[]) => void;
  /** 동선 휘기 (평면 무대와 같은 약속). 없으면 손잡이 없음 */
  onCurveMove?: (which: CurveWhich, dancerId: string, bend: CurveBend) => void;
  onCurveEnd?: () => void;
  onCurveLongPress?: (which: CurveWhich, dancerId: string, isTwoPoint: boolean) => void;
  /** 1박 테두리 깜빡임 */
  flash?: Flash | null;
};

type XY = { x: number; y: number };
type TouchLike = { pageX: number; pageY: number; identifier?: unknown; locationX?: number; locationY?: number };
type TouchEventLike = TouchLike & {
  touches?: ReadonlyArray<TouchLike>;
  changedTouches?: ReadonlyArray<TouchLike>;
  targetTouches?: ReadonlyArray<TouchLike>;
  shiftKey?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
};
type Timer = ReturnType<typeof setTimeout> | null;
type Gesture =
  | { kind: "none" }
  | { kind: "ring"; deg: number }
  | { kind: "curve"; handle: Handle; mid: XY; from: XY; moved: boolean; longPressed: boolean; timer: Timer }
  | { kind: "dancer"; id: string; ids: string[]; y: number; start: XY; places: Record<string, Point>; from: XY; moved: boolean; additive: boolean }
  /** 빈 곳(또는 옮길 수 없는 사람): 끌면 화면 돌리기 */
  | { kind: "turn"; from: XY; last: XY; moved: boolean; additive: boolean; timer: Timer }
  | { kind: "area"; from: XY; to: XY; moved: boolean }
  | { kind: "pinch"; dist: number; mid: XY };

const TAP_PX = 6;
const LONG_PRESS_MS = 500;
const NO_IDS: string[] = [];

function buzz() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** 장면을 버린다. 그림판이 먼저 사라졌으면(안드로이드) 정리 명령이 실패할 수 있다 */
function drop(scene: StageScene | null) {
  try {
    scene?.dispose();
  } catch {
    /* 그림판과 함께 이미 사라졌다 */
  }
}

function FlashBorder({ flash }: { flash: Flash }) {
  return useFlash(flash) ? <View style={styles.flash} pointerEvents="none" /> : null;
}

const Formation3D = memo(function Formation3D(props: Formation3DProps) {
  const {
    stage,
    dancers,
    frames,
    selectedIds,
    ghost = null,
    curves = null,
    nextGhost = null,
    nextFrom = null,
    nextCurves = null,
    facingRing = null,
    facingPanel = null,
    flash = null,
    onCurveMove,
  } = props;
  const latest = useLatest(props);

  const sceneRef = useRef<StageScene | null>(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  const [failed, setFailed] = useState(false);
  const handles = Boolean(onCurveMove);

  /* ───────── 장면에 값 넣기 ───────── */

  const applyPeople = useCallback(() => {
    const p = latest.current;
    sceneRef.current?.setPeople(p.dancers, p.frames.get().positions, p.selectedIds);
  }, [latest]);
  const applyTrails = useCallback(() => {
    const p = latest.current;
    sceneRef.current?.setTrails({
      dancers: p.dancers,
      positions: p.frames.get().positions,
      ghost: p.ghost ?? null,
      curves: p.curves ?? null,
      nextGhost: p.nextGhost ?? null,
      nextFrom: p.nextFrom ?? null,
      nextCurves: p.nextCurves ?? null,
      handles: Boolean(p.onCurveMove),
    });
  }, [latest]);
  const applyRing = useCallback(() => {
    const p = latest.current;
    sceneRef.current?.setRing(p.facingRing?.ids ?? null, p.facingRing?.facing ?? null, p.frames.get().positions);
  }, [latest]);
  const applySize = useCallback(() => {
    const { w, h } = sizeRef.current;
    const ratio = Platform.OS === "web" ? Math.min(2, PixelRatio.get()) : PixelRatio.get();
    if (w > 0 && h > 0) sceneRef.current?.resize(w, h, ratio);
  }, []);

  // 무대는 값이 같으면 다시 만들지 않는다 (사람을 옮겨도 문서가 새로 만들어진다)
  const stageKey = useMemo(() => JSON.stringify(stage), [stage]);
  useLayoutEffect(() => {
    sceneRef.current?.setStage(latest.current.stage);
  }, [latest, stageKey]);
  useLayoutEffect(applyPeople, [applyPeople, dancers, frames, selectedIds, stageKey]);
  useLayoutEffect(applyTrails, [
    applyTrails,
    dancers,
    frames,
    ghost,
    curves,
    nextGhost,
    nextFrom,
    nextCurves,
    handles,
    stageKey,
  ]);
  const ringIds = facingRing?.ids ?? NO_IDS;
  const ringFacing = facingRing?.facing ?? null;
  useLayoutEffect(applyRing, [applyRing, ringIds, ringFacing, frames, stageKey]);
  // 위에서 넣은 값을 한 번에 그린다 (바뀐 게 없으면 아무 일도 안 한다)
  useLayoutEffect(() => sceneRef.current?.flush());
  useLayoutEffect(() => {
    let shown = frames.get().positions;
    return frames.subscribe(() => {
      const { positions } = frames.get();
      if (positions === shown) return;
      shown = positions;
      applyPeople();
      applyRing();
      // 지금 자리에서 시작하거나 끝나는 동선만 (이동 중 동선은 출발 → 도착이라 그대로)
      const p = latest.current;
      if (p.ghost || (p.nextGhost && !p.nextFrom)) applyTrails();
      sceneRef.current?.flush();
    });
  }, [applyPeople, applyRing, applyTrails, frames, latest]);

  /* ───────── 글자 그림판: 이름 · 인원수 · 무대 숫자가 바뀔 때만 다시 ───────── */

  const textKey = useMemo(
    () => JSON.stringify([[...new Set([...stageTexts(stage), ...dancers.map((d) => d.name)])], dancers.length]),
    [stage, dancers],
  );
  const [labels, numbers] = useMemo(() => JSON.parse(textKey) as [string[], number], [textKey]);
  // 그림판이 새로 만들어지면(안드로이드) 글자도 다시 올린다
  const [surface, setSurface] = useState(0);
  const wanted = `${surface}|${textKey}`;
  const [made, setMade] = useState("");
  const onAtlas = useCallback(
    (texture: Texture, map: AtlasMap) => {
      const scene = sceneRef.current;
      if (scene) {
        scene.setAtlas(texture, map, wanted);
        applyPeople();
        applyTrails();
      } else texture.dispose();
      setMade(wanted);
    },
    [wanted, applyPeople, applyTrails],
  );

  /* ───────── 그림판 준비 · 정리 ───────── */

  const onReady = useCallback(
    (gl: GLContext, canvas: HTMLCanvasElement | null) => {
      drop(sceneRef.current);
      const scene = new StageScene(gl, canvas);
      sceneRef.current = scene;
      scene.afterFrame = () => panelRef.current?.();
      applySize();
      scene.setStage(latest.current.stage);
      applyPeople();
      applyTrails();
      applyRing();
      setSurface((n) => n + 1);
    },
    [applySize, applyPeople, applyTrails, applyRing, latest],
  );
  const onFail = useCallback(() => setFailed(true), []);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => sceneRef.current?.setPaused(s === "background"));
    return () => {
      sub.remove();
      const g = gesture.current;
      if ("timer" in g && g.timer) clearTimeout(g.timer);
      for (const t of cheerTimers.current) clearTimeout(t);
      drop(sceneRef.current);
      sceneRef.current = null;
    };
  }, []);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    sizeRef.current = { w, h };
    applySize();
  };

  /* ───────── 설정 창: 방향 원을 따라다닌다 ───────── */

  const panelRef = useRef<(() => void) | null>(null);
  const boxOf = useCallback(() => {
    const box = sceneRef.current?.ringBox();
    return box ? { box, host: sizeRef.current } : null;
  }, []);

  /* ───────── 누르기 (웹 onDown · onMove · onUp 순서 그대로) ───────── */

  const gesture = useRef<Gesture>({ kind: "none" });
  const origin = useRef<XY>({ x: 0, y: 0 });
  const mine = useRef<Set<unknown>>(new Set());
  const cheerTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const taps = useRef<{ id: string | null; n: number; at: number }>({ id: null, n: 0, at: 0 });
  // 영역 고르기 상자 · 꾹 눌러 준비된 자리 (무대 안 px)
  const [mark, setMark] = useState<{ armed: XY } | { from: XY; to: XY } | null>(null);

  const [responder] = useState(() => {
    const local = (t: TouchLike): XY => ({ x: t.pageX - origin.current.x, y: t.pageY - origin.current.y });
    const changed = (ne: TouchEventLike) => (ne.changedTouches && ne.changedTouches.length > 0 ? ne.changedTouches : [ne]);
    const own = (ne: TouchEventLike) => (ne.touches ?? []).filter((t) => mine.current.has(t.identifier));
    const inside = (t: TouchLike) => {
      const p = local(t);
      return p.x >= 0 && p.y >= 0 && p.x <= sizeRef.current.w && p.y <= sizeRef.current.h;
    };
    const extra = (ne: TouchEventLike) => Boolean(ne.shiftKey || ne.metaKey || ne.ctrlKey);

    const stopTimer = () => {
      const g = gesture.current;
      if ("timer" in g && g.timer) {
        clearTimeout(g.timer);
        g.timer = null;
      }
    };
    /** 하던 끌기를 마무리한다 (손을 떼거나, 다른 손가락이 닿거나, 응답을 뺏겼을 때) */
    const settle = () => {
      const g = gesture.current;
      stopTimer();
      gesture.current = { kind: "none" };
      if (g.kind === "ring") {
        sceneRef.current?.setPull(null);
        latest.current.facingRing?.onRotate(null, "end");
      }
      if (g.kind === "curve" && g.moved) latest.current.onCurveEnd?.();
      if (g.kind === "dancer" && g.moved) latest.current.onDragEnd?.();
      if (g.kind === "area") setMark(null);
    };

    const startPinch = ([a, b]: TouchLike[]) => {
      const p = local(a);
      const q = local(b);
      gesture.current = {
        kind: "pinch",
        dist: Math.max(1, Math.hypot(p.x - q.x, p.y - q.y)),
        mid: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 },
      };
    };

    const turnRing = (p: XY) => {
      const scene = sceneRef.current;
      const ring = scene?.ringSpot;
      const at = ring && scene.floorAt(p, ring.y);
      if (!ring || !at) return null;
      scene.setPull(at);
      return snapFacing(at.x - ring.c.x, at.y - ring.c.y);
    };

    const begin = (p: XY, ne: TouchEventLike) => {
      const scene = sceneRef.current;
      const P = latest.current;
      if (!scene) return;

      // 1) 방향 원
      const ring = scene.ringSpot;
      const at = ring && P.facingRing ? scene.floorAt(p, ring.y) : null;
      if (ring && at && Math.abs(Math.hypot(at.x - ring.c.x, at.y - ring.c.y) - ring.r) < 0.45) {
        const deg = turnRing(p) ?? 0;
        gesture.current = { kind: "ring", deg };
        P.facingRing?.onRotate(null, "start");
        P.facingRing?.onRotate(deg, "move");
        return;
      }

      // 2) 동선 가운데 점: 끌어서 휘기 · 꾹 누르면 점 1개 → 2개, 2개 → 곧게
      const handle = P.onCurveMove ? scene.handleAt(p) : null;
      if (handle) {
        const { a, b, bend, slot } = handle;
        const t = !isTwoPointCurve(bend) ? 0.5 : slot === 0 ? 1 / 3 : 2 / 3;
        const g: Gesture = {
          kind: "curve",
          handle,
          mid: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
          from: p,
          moved: false,
          longPressed: false,
          timer: null,
        };
        g.timer = setTimeout(() => {
          g.timer = null;
          if (gesture.current !== g || g.moved) return;
          g.longPressed = true;
          buzz();
          latest.current.onCurveLongPress?.(handle.which, handle.id, isTwoPointCurve(bend));
        }, LONG_PRESS_MS);
        gesture.current = g;
        return;
      }

      // 3) 사람: 화면 돌리기 대신 끌어 옮기기 (고른 사람을 누르면 고른 사람 모두)
      const additive = extra(ne);
      const id = P.onDragMove && !additive ? scene.dancerAt(p) : null;
      const y = id ? scene.heightOf(id) : 0;
      const start = id ? scene.floorAt(p, y) : null;
      if (id && start) {
        const ids = P.selectedIds.includes(id) ? P.selectedIds : [id];
        const { positions } = P.frames.get();
        const places: Record<string, Point> = {};
        for (const k of ids) if (positions[k]) places[k] = positions[k];
        gesture.current = { kind: "dancer", id, ids, y, start, places, from: p, moved: false, additive };
        return;
      }

      // 4) 빈 곳: 끌기 = 화면 돌리기, 꾹 누른 다음 끌기 = 영역 고르기
      const g: Gesture = { kind: "turn", from: p, last: p, moved: false, additive, timer: null };
      if (P.onSelectArea) {
        g.timer = setTimeout(() => {
          g.timer = null;
          if (gesture.current !== g || g.moved) return;
          gesture.current = { kind: "area", from: p, to: p, moved: false };
          setMark({ armed: p });
          buzz();
        }, LONG_PRESS_MS);
      }
      gesture.current = g;
    };

    /** 끌지 않고 뗐다: 그 자리 사람 고르기 */
    const tap = (p: XY, additive: boolean) => {
      const scene = sceneRef.current;
      if (!scene) return;
      const id = scene.dancerAt(p);
      latest.current.onSelect(id, additive);
      // 숨은 기능: 같은 사람을 빠르게 5번 누르면 만취 시그니처 포즈 (4초)
      const now = Date.now();
      const t = taps.current;
      taps.current = id && t.id === id && now - t.at < 450 ? { id, n: t.n + 1, at: now } : { id, n: 1, at: now };
      if (id && taps.current.n >= 5) {
        taps.current = { id: null, n: 0, at: 0 };
        if (scene.isCheering(id)) return;
        scene.setCheers(id, true);
        cheerTimers.current.push(setTimeout(() => sceneRef.current?.setCheers(id, false), 4000));
      }
    };

    const move = (p: XY) => {
      const g = gesture.current;
      const scene = sceneRef.current;
      const P = latest.current;
      if (!scene) return;
      const far = "from" in g && Math.hypot(p.x - g.from.x, p.y - g.from.y) > TAP_PX;
      if (g.kind === "ring") {
        const deg = turnRing(p);
        if (deg == null || deg === g.deg) return;
        g.deg = deg;
        P.facingRing?.onRotate(deg, "move");
      } else if (g.kind === "curve") {
        if (g.longPressed || (!g.moved && !far)) return;
        g.moved = true;
        stopTimer();
        const at = scene.floorAt(p, 0.03);
        if (!at) return;
        const dx = at.x - g.mid.x;
        const dy = at.y - g.mid.y;
        const { bend, slot, which, id } = g.handle;
        const next = bend && isTwoPointCurve(bend) ? (slot === 0 ? { ...bend, dx, dy } : { ...bend, dx2: dx, dy2: dy }) : { dx, dy };
        P.onCurveMove?.(which, id, next);
      } else if (g.kind === "dancer") {
        if (!g.moved && !far) return;
        if (!g.moved && !P.selectedIds.includes(g.id)) P.onSelect(g.id, false);
        g.moved = true;
        const at = scene.floorAt(p, g.y);
        if (!at) return;
        const moves: Record<string, Point> = {};
        for (const [id, q] of Object.entries(g.places)) moves[id] = { ...q, x: q.x + at.x - g.start.x, y: q.y + at.y - g.start.y };
        P.onDragMove?.(moves, g.id);
      } else if (g.kind === "turn") {
        if (!g.moved && !far) return;
        g.moved = true;
        stopTimer();
        scene.rotate(p.x - g.last.x, p.y - g.last.y);
        g.last = p;
      } else if (g.kind === "area") {
        g.to = p;
        if (!g.moved && !far) return;
        g.moved = true;
        setMark({ from: g.from, to: p });
      }
    };

    const finish = () => {
      const g = gesture.current;
      const P = latest.current;
      settle();
      if (g.kind === "turn" && !g.moved) tap(g.last, g.additive);
      if (g.kind === "dancer" && !g.moved) tap(g.from, g.additive);
      if (g.kind === "area" && g.moved) {
        const ids = sceneRef.current?.dancersIn(
          Math.min(g.from.x, g.to.x),
          Math.min(g.from.y, g.to.y),
          Math.max(g.from.x, g.to.x),
          Math.max(g.from.y, g.to.y),
        );
        if (ids) P.onSelectArea?.(ids);
      }
    };

    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e: GestureResponderEvent) => {
        const ne = e.nativeEvent as unknown as TouchEventLike;
        // 이 뷰를 누른 손가락만 센다 (iOS 는 같은 순간 다른 뷰에 닿은 손가락도 섞어 준다: Stage.tsx 와 같은 처리)
        const onMe = Platform.OS === "ios" ? new Set((ne.targetTouches ?? []).map((t) => t.identifier)) : null;
        const list = changed(ne).filter((t) => !onMe || onMe.size === 0 || onMe.has(t.identifier));
        const first = list[0] ?? ne;
        origin.current = {
          x: first.pageX - (first.locationX ?? ne.locationX ?? 0),
          y: first.pageY - (first.locationY ?? ne.locationY ?? 0),
        };
        mine.current = new Set(list.map((t) => t.identifier));
        gesture.current = { kind: "none" };
        const touches = own(ne);
        if (touches.length >= 2) startPinch(touches);
        else begin(local(first), ne);
      },
      onPanResponderStart: (e: GestureResponderEvent) => {
        const ne = e.nativeEvent as unknown as TouchEventLike;
        let added = false;
        for (const t of changed(ne)) {
          if (mine.current.has(t.identifier) || !inside(t)) continue;
          mine.current.add(t.identifier);
          added = true;
        }
        if (!added) return;
        const touches = own(ne);
        if (touches.length === 1 && gesture.current.kind === "none") return begin(local(touches[0]), ne);
        if (touches.length < 2) return;
        settle();
        startPinch(touches);
      },
      onPanResponderMove: (e: GestureResponderEvent) => {
        const touches = own(e.nativeEvent as unknown as TouchEventLike);
        if (touches.length === 0) return;
        const g = gesture.current;
        if (touches.length === 1) return move(local(touches[0]));
        if (g.kind !== "pinch") return;
        const { dist, mid } = g;
        startPinch(touches);
        const now = gesture.current as Extract<Gesture, { kind: "pinch" }>;
        sceneRef.current?.zoom(now.dist / dist);
        sceneRef.current?.panBy(now.mid.x - mid.x, now.mid.y - mid.y);
      },
      onPanResponderEnd: (e: GestureResponderEvent) => {
        const ne = e.nativeEvent as unknown as TouchEventLike;
        let lifted = false;
        for (const t of changed(ne)) if (mine.current.delete(t.identifier)) lifted = true;
        if (!lifted) return;
        const left = own(ne);
        // 두 손가락 중 하나를 떼면 남은 손가락으로 이어서 돌린다 (OrbitControls 와 같게)
        if (gesture.current.kind === "pinch" && left.length === 1) {
          const p = local(left[0]);
          gesture.current = { kind: "turn", from: p, last: p, moved: true, additive: false, timer: null };
        } else if (left.length === 0 && (ne.touches?.length ?? 0) > 0) finish();
      },
      onPanResponderRelease: () => {
        mine.current.clear();
        finish();
      },
      onPanResponderTerminate: () => {
        mine.current.clear();
        settle();
      },
    });
  });

  if (failed) {
    return (
      <View style={[styles.wrap, styles.center]}>
        <Text style={styles.fail}>이 기기에서는 3D 보기를 쓸 수 없어요</Text>
      </View>
    );
  }
  return (
    <View style={styles.wrap} onLayout={onLayout}>
      <GLSurface onReady={onReady} onFail={onFail} />
      {surface > 0 && made !== wanted ? <TextAtlas key={wanted} labels={labels} numbers={numbers} onReady={onAtlas} /> : null}
      <View
        style={[StyleSheet.absoluteFill, WEB_NO_SELECT]}
        accessibilityLabel="3D 무대"
        {...responder.panHandlers}
        {...webWheel(sceneRef)}
      />
      {mark && "armed" in mark ? <View style={[styles.armed, { left: mark.armed.x - 22, top: mark.armed.y - 22 }]} pointerEvents="none" /> : null}
      {mark && "from" in mark ? (
        <View
          pointerEvents="none"
          style={[
            styles.area,
            {
              left: Math.min(mark.from.x, mark.to.x),
              top: Math.min(mark.from.y, mark.to.y),
              width: Math.abs(mark.from.x - mark.to.x),
              height: Math.abs(mark.from.y - mark.to.y),
            },
          ]}
        />
      ) : null}
      {facingRing && facingPanel ? (
        <RingPanel boxOf={boxOf} follow={panelRef}>
          {facingPanel}
        </RingPanel>
      ) : null}
      {flash ? <FlashBorder flash={flash} /> : null}
    </View>
  );
});

type BoxOf = () => { box: { x0: number; y0: number; x1: number; y1: number }; host: { w: number; h: number } } | null;

/** 몸 높이 창. 화면을 돌리는 동안 이 창만 다시 그린다 */
function RingPanel({ boxOf, follow, children }: { boxOf: BoxOf; follow: { current: (() => void) | null }; children: ReactNode }) {
  const size = useRef<{ w: number; h: number } | null>(null);
  const [spot, setSpot] = useState<{ left: number; top: number } | null>(null);
  const place = useCallback(() => {
    const at = boxOf();
    if (!at || !size.current) return;
    const next = placePanel(size.current, at.host, at.box);
    setSpot((cur) => (cur && cur.left === next.left && cur.top === next.top ? cur : next));
  }, [boxOf]);
  useEffect(() => {
    follow.current = place;
    return () => {
      follow.current = null;
    };
  }, [follow, place]);
  return (
    <View style={[styles.panel, spot ?? styles.panelHidden]}>
      <View
        onLayout={(e) => {
          size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
          place();
        }}
      >
        {children}
      </View>
    </View>
  );
}

/** 웹 빌드: 마우스 휠로 확대 (OrbitControls 와 같은 빠르기) */
function webWheel(scene: { current: StageScene | null }) {
  if (Platform.OS !== "web") return null;
  const onWheel = (e: { deltaY: number }) => scene.current?.zoom(Math.pow(0.95, e.deltaY * 0.01));
  return { onWheel } as object;
}

const WEB_NO_SELECT =
  Platform.OS === "web" ? ({ touchAction: "none", userSelect: "none", cursor: "grab" } as unknown as ViewStyle) : null;

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, overflow: "hidden" },
  center: { alignItems: "center", justifyContent: "center" },
  fail: { color: colors.textMuted, fontSize: 14 },
  // .fm3d__armed
  armed: {
    position: "absolute",
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: "rgba(242, 242, 243, 0.15)",
  },
  // .fm3d__marquee
  area: {
    position: "absolute",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.accent,
    backgroundColor: "rgba(242, 242, 243, 0.12)",
  },
  panel: { position: "absolute", zIndex: 4 },
  panelHidden: { left: 0, top: 0, opacity: 0 },
  // .fmStageWrap--one
  flash: { ...StyleSheet.absoluteFill, borderWidth: 3, borderColor: colors.text },
});

export default Formation3D;
