import * as Haptics from "expo-haptics";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import {
  Animated,
  Easing,
  PanResponder,
  Platform,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type ViewStyle,
} from "react-native";
import Svg, { Circle, G, Line, Path, Polygon, Rect, Text as SvgText, type TextProps } from "react-native-svg";
import { placePanel } from "@/lib/placePanel";
import { useStageMouse } from "@/lib/pointerInput";
import { clampStageZoom, useStageView, type StageViewState, type StageViewStore } from "@/lib/stageView";
import { colors } from "@/lib/theme";
import {
  DANCER_RADIUS,
  cubicPoint,
  curveAnchors,
  curveControls,
  distanceMarks,
  gridXs,
  gridYs,
  isTwoPointCurve,
  markObject,
  stageOutline,
  stageShape,
} from "@/model/formationModel";
import { MarkGlyph } from "./MarkGlyph";

export type Point = { x: number; y: number; facing?: number; level?: number };
export type Dancer = {
  id: string;
  name: string;
  color: string;
  /** 팀 대형에서 팀원으로 넣은 사람이면 그 팀원 */
  memberId?: string | null;
};
export type CurveBend = { dx: number; dy: number; dx2?: number; dy2?: number };
export type CurveWhich = "prev" | "next";
export type StageMark = {
  id: string;
  x: number;
  y: number;
  shape: string;
  color: string;
  rot?: number;
  size?: number;
};
/** 방향 원: 고른 사람들 · 공통 방향(다르면 null) · 돌리기 (start → move… → end) */
export type FacingRing = {
  ids: string[];
  facing: number | null;
  onRotate: (deg: number | null, phase: "start" | "move" | "end") => void;
};
export type StageSpec = {
  width: number;
  depth: number;
  grid?: number;
  front?: number;
  back?: number;
  left?: number;
  right?: number;
  thrust?: { width: number; depth: number; offset: number } | null;
  marks?: StageMark[];
};

type Props = {
  stage: StageSpec;
  dancers: Dancer[];
  positions: Record<string, Point>;
  /** 이전 대형 자리: 흐리게 + 동선 */
  ghost?: Record<string, Point> | null;
  curves?: Record<string, CurveBend> | null;
  /** 다음 대형 자리 (또는 이동 중 도착 자리): 흐리게 + 이동할 동선 */
  nextGhost?: Record<string, Point> | null;
  /** 이동 중일 때 출발 대형 위치 (지나간 앞부분은 nextStart로 잘라냄) */
  nextFrom?: Record<string, Point> | null;
  /** 이동 중 0~1 진행도 (이미 지나간 동선 자르기) */
  nextStart?: number;
  nextCurves?: Record<string, CurveBend> | null;
  selectedIds: string[];
  /** 화면 이동 · 확대 (핀치 · 빈 곳 끌기 · 줌 버튼이 함께 쓰는 저장소) */
  view: StageViewStore;
  /** 관객이 아니라 춤추는 쪽에서 보기 (위아래 · 좌우 180° 뒤집기) */
  flipped?: boolean;
  /** 연습실 거울 모드 (좌우 반전, 저장 좌표는 그대로) */
  mirrored?: boolean;
  editable: boolean;
  /** 댄서 고르기 · 영역 고르기를 받을지 (재생 모드는 false: 무대 이동 · 확대만) */
  selectable?: boolean;
  /** 다중 선택 모드: 누를 때마다 더하기/빼기, 영역 고르기도 더하기 */
  multiSelectMode?: boolean;
  /** 마킹 · 사물 편집 모드 */
  markMode?: boolean;
  selectedMarkId?: string | null;
  /** 1박 테두리 깜빡임 */
  beatFlash?: boolean;
  /** 고른 사람이 바뀔 때 (누르기 · 영역 고르기 · 빈 곳 누르기) */
  onSelectionChange: (ids: string[]) => void;
  /** 드래그 중: 아직 기록하지 않는 위치 */
  /** 끄는 중: 잡은 자리 + 같은 이동량 (grabbedId = 손가락으로 잡은 사람, 웹 onDrag({dx,dy}, grabbedId, ids)) */
  onDragMove: (moves: Record<string, Point>, grabbedId: string) => void;
  onDragEnd: () => void;
  /** 동선 곡선 편집 (이전/다음 대형 동선 모두 지원) */
  onCurveMove?: (which: CurveWhich, dancerId: string, bend: CurveBend) => void;
  onCurveEnd?: () => void;
  /** 동선 원 꾹 누르기: 점 1개(또는 직선) → 점 2개, 점 2개 → 곧게 */
  onCurveLongPress?: (which: CurveWhich, dancerId: string, isTwoPoint: boolean) => void;
  /** 댄서 꾹 누르기: 그 자리 메뉴 (pageX · pageY = 누른 자리) */
  onDancerMenu?: (ids: string[], pageX: number, pageY: number) => void;
  /** 빈 무대 오른쪽 버튼 (웹 빌드에서만. 터치로 꾹 누르면 영역 고르기) */
  onStageMenu?: (point: { x: number; y: number }, pageX: number, pageY: number) => void;
  /** 3D 설정: 고른 사람들 둘레 방향 원 */
  facingRing?: FacingRing | null;
  /** PC/패드: 방향 원 둘레에 띄우는 몸 높이 창 (폰은 null, 아래 메뉴에) */
  facingPanel?: ReactNode;
  /** 마킹 편집 콜백 */
  onSelectMark?: (id: string | null) => void;
  onAddMark?: (point: { x: number; y: number }) => void;
  onMoveMark?: (id: string, point: { x: number; y: number }) => void;
  onMoveMarkEnd?: () => void;
};

type StageShapeResult = {
  bounds: { x0: number; y0: number; x1: number; y1: number };
  floor: { x0: number; y0: number; x1: number; y1: number } | null;
  thrust: { x: number; width: number; depth: number } | null;
};

type DistPin = { axis: "x" | "y"; at: number } | null;

const PAD = 0.96;
const PATH_TRIM = DANCER_RADIUS + 0.06;
/** 웹 FormationStage.jsx 그대로: 이만큼 움직여야 끌기, 이만큼 누르고 있으면 꾹 누르기 */
const DRAG_THRESHOLD_PX = 4;
const LONG_PRESS_MS = 500;
/** 방향 원 잡는 곳: 둘레 띠 폭(0.45) · 손잡이 반지름 (웹 .fmFacingRing__hit) */
const RING_BAND_HIT = 0.225;
const RING_KNOB_HIT = 0.3;
/** 영역 고르기 · 꾹 누름 표시 색 (편집 화면 accent = 글자색) */
const ACCENT_FILL_12 = "rgba(242, 242, 243, 0.12)";
const ACCENT_FILL_15 = "rgba(242, 242, 243, 0.15)";

type XY = { x: number; y: number };
type TouchLike = { pageX: number; pageY: number; identifier?: unknown; locationX?: number; locationY?: number };
type TouchEventLike = TouchLike & {
  touches?: ReadonlyArray<TouchLike>;
  changedTouches?: ReadonlyArray<TouchLike>;
  targetTouches?: ReadonlyArray<TouchLike>;
};

/** 웹 navigator.vibrate(12) 자리: 가벼운 진동 한 번 */
function buzz() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

const lerpPoint = (a: { x: number; y: number }, b: { x: number; y: number }, t: number) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/** 점 색이 밝으면 진한 숫자, 어두우면 흰 숫자 (웹 FormationStage.jsx numberInk 그대로) */
function numberInk(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? ""));
  if (!m) return "#141414";
  const n = parseInt(m[1], 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? "rgba(20, 20, 20, 0.88)" : "#ffffff";
}

/** 3차 베지어 blossom f(u, v, w) */
function blossom(
  pts: { x: number; y: number }[],
  u: number,
  v: number,
  w: number,
): { x: number; y: number } {
  const step = (ps: { x: number; y: number }[], t: number) =>
    ps.slice(1).map((p, i) => ({
      x: ps[i].x + (p.x - ps[i].x) * t,
      y: ps[i].y + (p.y - ps[i].y) * t,
    }));
  return step(step(step(pts, u), v), w)[0];
}

/**
 * 화면에 그릴 동선 (3차 베지어). 양 끝은 점 안으로 파고들지 않게 PATH_TRIM 만큼 잘라낸다.
 * start > 0 이면 이미 지나간 앞부분(0~start)을 잘라내어 남은 동선만 그린다.
 */
function curveGeometry(
  from: { x: number; y: number },
  to: { x: number; y: number },
  controls: [{ x: number; y: number }, { x: number; y: number }],
  start = 0,
): { d: string | null; tail: { x1: number; y1: number; x2: number; y2: number } | null } {
  const [c1, c2] = controls;
  const pts = [from, c1, c2, to];
  let len = 0;
  let prev = from;
  for (let i = 1; i <= 12; i += 1) {
    const p = cubicPoint(from, c1, c2, to, i / 12) as { x: number; y: number };
    len += Math.hypot(p.x - prev.x, p.y - prev.y);
    prev = p;
  }
  if (len <= PATH_TRIM * 2) return { d: null, tail: null };
  const t1 = 1 - PATH_TRIM / len;
  const t0 = Math.max(PATH_TRIM / len, start + (start > 0 ? PATH_TRIM / len : 0));
  if (t0 >= t1) return { d: null, tail: null };
  const p0 = blossom(pts, t0, t0, t0);
  const q1 = blossom(pts, t0, t0, t1);
  const q2 = blossom(pts, t0, t1, t1);
  const p1 = blossom(pts, t1, t1, t1);
  return {
    d: `M${p0.x} ${p0.y} C${q1.x} ${q1.y} ${q2.x} ${q2.y} ${p1.x} ${p1.y}`,
    tail: { x1: q2.x, y1: q2.y, x2: p1.x, y2: p1.y },
  };
}

/** 선 끝(x2,y2)에 붙이는 작은 화살촉 (웹 FormationStage.jsx arrowHead 그대로) */
function arrowHead(tail: { x1: number; y1: number; x2: number; y2: number }, size = 0.16): string {
  const { x1, y1, x2, y2 } = tail;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const bx = x2 - ux * size;
  const by = y2 - uy * size;
  const half = size * 0.55;
  return `${x2},${y2} ${bx - uy * half},${by + ux * half} ${bx + uy * half},${by - ux * half}`;
}

/** 무대 좌표 ↔ 화면 좌표 변환기 (flipped: 180° 회전, mirrored: 좌우 반전) */
function makeCoordMap(width: number, depth: number, flipped: boolean, mirrored: boolean) {
  const flipX = flipped !== mirrored;
  const fx = (x: number) => (flipX ? width - x : x);
  const fy = (y: number) => (flipped ? depth - y : y);
  return { fx, fy, flipX };
}

/**
 * 정적 무대 배경 레이어 (React.memo):
 * 바닥 · 본무대 테두리 · 격자선 · 가운데 점선 · 거리 눈금 · 강조선 · 관객/크기 라벨 · 마킹
 * 댄서 드래그/재생/점프 프레임에는 절대 다시 그리지 않는다 (Expo Go 렉 방지 핵심).
 */
const StageBackground = memo(function StageBackground({
  stage,
  shape,
  flipped,
  mirrored,
  beatFlash,
  markMode,
  selectedMarkId,
  distPin,
}: {
  stage: StageSpec;
  shape: StageShapeResult;
  flipped: boolean;
  mirrored: boolean;
  beatFlash: boolean;
  markMode: boolean;
  selectedMarkId: string | null;
  distPin: DistPin;
}) {
  const b = shape.bounds;
  const { fx, fy } = useMemo(
    () => makeCoordMap(stage.width, stage.depth, flipped, mirrored),
    [stage.width, stage.depth, flipped, mirrored],
  );

  const geom = useMemo(() => {
    const outline = (stageOutline(shape) as Point[])
      .map((p) => `${fx(p.x)},${fy(p.y)}`)
      .join(" ");
    const xs = gridXs(stage, b.x0, b.x1) as number[];
    const ys = gridYs(stage, b.y0, b.y1) as number[];
    const marksAt = distanceMarks(stage) as {
      xs: { x: number; label: number; key: string }[];
      ys: { y: number; label: number }[];
    };
    const thrust = shape.thrust;
    const frontAt = (x: number) =>
      thrust && x >= thrust.x - 1e-6 && x <= thrust.x + thrust.width + 1e-6 ? stage.depth + thrust.depth : stage.depth;
    return { outline, xs, ys, marksAt, frontAt };
  }, [stage, shape, b.x0, b.x1, b.y0, b.y1, fx, fy]);

  const floor = shape.floor;
  const distLine = useMemo(() => {
    if (!distPin) return null;
    if (distPin.axis === "x") {
      return {
        x1: fx(distPin.at),
        y1: fy(0),
        x2: fx(distPin.at),
        y2: fy(geom.frontAt(distPin.at)),
      };
    }
    return {
      x1: fx(0),
      y1: fy(distPin.at),
      x2: fx(stage.width),
      y2: fy(distPin.at),
    };
  }, [distPin, fx, fy, geom, stage.width]);

  const sizeLabel =
    `${stage.width} × ${stage.depth}칸` +
    (stage.thrust ? ` · 돌출 ${stage.thrust.width}×${stage.thrust.depth}칸` : "") +
    (mirrored ? " · 좌우 반전" : "");

  const topEdge = Math.min(fy(b.y0), fy(b.y1));
  const bottomEdge = Math.max(fy(b.y0), fy(b.y1));
  const leftEdge = Math.min(fx(b.x0), fx(b.x1));

  return (
    <G>
      {/* 무대 아래 여유 공간 */}
      {floor ? (
        <Rect
          x={Math.min(fx(floor.x0), fx(floor.x1))}
          y={Math.min(fy(floor.y0), fy(floor.y1))}
          width={floor.x1 - floor.x0}
          height={floor.y1 - floor.y0}
          fill={colors.floor}
        />
      ) : null}

      {/* 본무대 + 돌출무대 외곽 */}
      <Polygon
        points={geom.outline}
        fill={colors.stage}
        stroke={beatFlash ? colors.text : colors.stageOutline}
        strokeWidth={beatFlash ? 0.09 : 0.03}
      />

      {/* 탭해서 고정한 거리 강조선 */}
      {distLine ? (
        <Line
          x1={distLine.x1}
          y1={distLine.y1}
          x2={distLine.x2}
          y2={distLine.y2}
          stroke={colors.text}
          strokeWidth={0.045}
          opacity={0.75}
        />
      ) : null}

      {/* 격자선 · 가운데 점선 · 동선: 화면 픽셀 굵기로 고정 (웹 18-motion.css non-scaling-stroke —
          무대 단위로 두면 폰에선 1px 보다 가늘어 끊기고, 크게 확대하면 굵어진다) */}
      {/* 격자선 */}
      {geom.xs.map((x) => {
        if (Math.abs(x - stage.width / 2) < 1e-6) return null;
        return (
          <Line
            key={`gx${x}`}
            x1={fx(x)}
            y1={fy(b.y0)}
            x2={fx(x)}
            y2={fy(b.y1)}
            stroke={colors.stageGrid}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
      {geom.ys.map((y) => (
        <Line
          key={`gy${y}`}
          x1={fx(b.x0)}
          y1={fy(y)}
          x2={fx(b.x1)}
          y2={fy(y)}
          stroke={colors.stageGrid}
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      ))}

      {/* 중앙선 (웹 01-editor-layout.css .fmStage__center 점선 그대로) */}
      <Line
        x1={fx(stage.width / 2)}
        y1={fy(0)}
        x2={fx(stage.width / 2)}
        y2={fy(stage.depth)}
        stroke={colors.stageCenter}
        strokeWidth={1}
        strokeDasharray="5 4"
        vectorEffect="non-scaling-stroke"
      />

      {/* 가로 거리 눈금 (무대 앞쪽, 돌출 무대 반영) */}
      {geom.marksAt.xs.map((m) => {
        const yEdge = geom.frontAt(m.x);
        const on = distPin?.axis === "x" && distPin.at === m.x;
        const tx = fx(m.x);
        const tyA = fy(yEdge);
        const tyB = fy(yEdge + 0.1);
        const tyT = fy(yEdge + 0.28);
        return (
          <G key={`dx${m.key}`}>
            <Line
              x1={tx}
              y1={tyA}
              x2={tx}
              y2={tyB}
              stroke={on ? colors.text : colors.textMuted}
              strokeWidth={on ? 0.03 : 0.018}
            />
            <StageText
              x={tx}
              y={tyT}
              fontSize={0.21}
              fontWeight={on ? "700" : "400"}
              fill={on ? colors.text : colors.textMuted}
              textAnchor="middle"
              alignmentBaseline="central"
            >
              {m.label}
            </StageText>
          </G>
        );
      })}

      {/* 세로 거리 눈금 (무대 왼쪽 가장자리) */}
      {geom.marksAt.ys.map((m) => {
        const on = distPin?.axis === "y" && distPin.at === m.y;
        const ty = fy(m.y);
        const txA = fx(0);
        const txB = fx(-0.1);
        const txT = fx(-0.28);
        return (
          <G key={`dy${m.label}`}>
            <Line
              x1={txA}
              y1={ty}
              x2={txB}
              y2={ty}
              stroke={on ? colors.text : colors.textMuted}
              strokeWidth={on ? 0.03 : 0.018}
            />
            <StageText
              x={txT}
              y={ty}
              fontSize={0.21}
              fontWeight={on ? "700" : "400"}
              fill={on ? colors.text : colors.textMuted}
              textAnchor="middle"
              alignmentBaseline="central"
            >
              {m.label}
            </StageText>
          </G>
        );
      })}

      {/* 무대 크기 라벨 (웹 fmStage__size 그대로) */}
      <StageText
        x={leftEdge}
        y={flipped ? bottomEdge + 0.56 : topEdge - 0.3}
        fontSize={0.23}
        fill={colors.textMuted}
        textAnchor="start"
      >
        {sizeLabel}
      </StageText>

      {/* 관객 쪽 표시 */}
      <StageText
        x={fx(stage.width / 2)}
        y={flipped ? topEdge - 0.56 : bottomEdge + 0.76}
        fontSize={0.27}
        fill={colors.textSub}
        textAnchor="middle"
      >
        관객
      </StageText>

      {/* 무대 마킹 · 사물 */}
      {(stage.marks ?? []).map((m) => {
        const isSelectedMark = markMode && m.id === selectedMarkId;
        const rot = (mirrored ? -1 : 1) * (m.rot || 0) + (flipped ? 180 : 0);
        const obj = markObject(m) as { w: number; d: number } | null;
        return (
          <G key={m.id} transform={`translate(${fx(m.x)} ${fy(m.y)}) rotate(${rot})`} opacity={markMode ? 1 : 0.85}>
            {isSelectedMark ? (
              obj ? (
                <Rect
                  x={-obj.w / 2 - 0.08}
                  y={-obj.d / 2 - 0.08}
                  width={obj.w + 0.16}
                  height={obj.d + 0.16}
                  rx={0.08}
                  fill="none"
                  stroke={colors.accent}
                  strokeWidth={0.045}
                  strokeDasharray="0.1 0.08"
                />
              ) : (
                <Circle
                  r={0.34 * (m.size || 1)}
                  fill="none"
                  stroke={colors.accent}
                  strokeWidth={0.045}
                  strokeDasharray="0.1 0.08"
                />
              )
            ) : null}
            <MarkGlyph shape={m.shape} color={m.color} size={m.size || 1} />
          </G>
        );
      })}
    </G>
  );
});


type CoordFn = (v: number) => number;

/** 화면 방향 단위 벡터 (flipped · mirrored 반영, 웹 FormationStage.jsx viewDir 그대로) */
function viewDirOf(deg: number, flipX: boolean, flipped: boolean) {
  const rad = (deg * Math.PI) / 180;
  return {
    x: Math.sin(rad) * (flipX ? -1 : 1),
    y: Math.cos(rad) * (flipped ? -1 : 1),
  };
}

/** 무대 좌표(m) 글자. 안드로이드 react-native-svg 는 1 미만 글꼴 크기의 글자 너비를 잘못 재서 가운데 맞춤이 왼쪽으로 밀린다
 *  → 100 배 크기로 그리고 1/100 로 줄인다 (웹 · iOS 에서도 모양은 같다) */
const TEXT_UNIT = 100;
function StageText({ x, y, fontSize, ...rest }: Omit<TextProps, "x" | "y" | "fontSize"> & { x: number; y: number; fontSize: number }) {
  return (
    <G transform={`translate(${x} ${y}) scale(${1 / TEXT_UNIT})`}>
      <SvgText x={0} y={0} fontSize={fontSize * TEXT_UNIT} {...rest} />
    </G>
  );
}

/**
 * 이전 대형 고스트 · 동선, 다음 대형 예고 · 남은 동선, 곡선 조절점 (React.memo).
 * 화면 이동 · 핀치 · 영역 상자 · 방향 원 프레임에는 바뀌는 게 없어 다시 그리지 않는다.
 */
const StagePaths = memo(function StagePaths({
  dancers,
  positions,
  ghost,
  curves,
  nextGhost,
  nextFrom,
  nextStart,
  nextCurves,
  selected,
  fx,
  fy,
  markMode,
  showCurveHandles,
}: {
  dancers: Dancer[];
  positions: Record<string, Point>;
  ghost: Record<string, Point> | null;
  curves: Record<string, CurveBend> | null;
  nextGhost: Record<string, Point> | null;
  nextFrom: Record<string, Point> | null;
  nextStart: number;
  nextCurves: Record<string, CurveBend> | null;
  selected: Set<string>;
  fx: CoordFn;
  fy: CoordFn;
  markMode: boolean;
  showCurveHandles: boolean;
}) {
  const r = DANCER_RADIUS;
  const toView = (pt: XY) => ({ x: fx(pt.x), y: fy(pt.y) });
  const viewControls = (a: Point, bPt: Point, bend?: CurveBend | null) => {
    const [c1, c2] = curveControls(a, bPt, bend) as [XY, XY];
    return [toView(c1), toView(c2)] as [XY, XY];
  };
  return (
    <G>
              {/* 다음 대형 예고 & 이동 중 남은 동선 (웹 FormationStage.jsx nextPaths 그대로) */}
              {nextGhost && !markMode
                ? dancers.map((d) => {
                    const rawFrom = nextFrom?.[d.id] ?? positions[d.id];
                    const rawTo = nextGhost[d.id];
                    if (!rawFrom || !rawTo) return null;
                    const on = selected.has(d.id);
                    const bend = nextCurves?.[d.id] ?? null;
                    const g = curveGeometry(
                      toView(rawFrom),
                      toView(rawTo),
                      viewControls(rawFrom, rawTo, bend),
                      nextFrom ? nextStart : 0,
                    );
                    const to = toView(rawTo);
                    const anchors =
                      showCurveHandles && !nextFrom && Math.hypot(rawFrom.x - rawTo.x, rawFrom.y - rawTo.y) > PATH_TRIM * 2
                        ? (curveAnchors(rawFrom, rawTo, bend) as XY[])
                        : [];
                    return (
                      <G key={`n${d.id}`}>
                        {g.d ? (
                          <Path
                            d={g.d}
                            stroke={d.color}
                            strokeWidth={2.4}
                            strokeLinecap="round"
                            strokeDasharray="0.1 5"
                            vectorEffect="non-scaling-stroke"
                            fill="none"
                            opacity={on ? 1 : 0.6}
                          />
                        ) : null}
                        {g.tail ? (
                          <Polygon points={arrowHead(g.tail, 0.13)} fill={d.color} opacity={on ? 1 : 0.5} />
                        ) : null}
                        <Circle
                          cx={to.x}
                          cy={to.y}
                          r={r * 0.75}
                          fill={d.color}
                          fillOpacity={on ? 0.3 : 0.16}
                          stroke={d.color}
                          strokeWidth={1}
                          strokeOpacity={on ? 1 : 0.5}
                          vectorEffect="non-scaling-stroke"
                        />
                        {anchors.map((anc, idx) => (
                          <Circle
                            key={idx}
                            cx={fx(anc.x)}
                            cy={fy(anc.y)}
                            r={bend ? 0.11 : 0.085}
                            fill={bend ? d.color : colors.stage}
                            stroke={d.color}
                            strokeWidth={0.03}
                            opacity={selected.size === 0 || on ? 0.95 : 0.35}
                          />
                        ))}
                      </G>
                    );
                  })
                : null}

              {/* 이전 대형 고스트 & 동선 (+ 곡선 조절점, 웹 FormationStage.jsx paths 그대로) */}
              {ghost && !markMode
                ? dancers.map((d) => {
                    const rawFrom = ghost[d.id];
                    const rawTo = positions[d.id];
                    if (!rawFrom || !rawTo) return null;
                    const on = selected.has(d.id);
                    const bend = curves?.[d.id] ?? null;
                    const g = curveGeometry(toView(rawFrom), toView(rawTo), viewControls(rawFrom, rawTo, bend));
                    const from = toView(rawFrom);
                    const anchors =
                      showCurveHandles && Math.hypot(rawFrom.x - rawTo.x, rawFrom.y - rawTo.y) > PATH_TRIM * 2
                        ? (curveAnchors(rawFrom, rawTo, bend) as XY[])
                        : [];
                    return (
                      <G key={`g${d.id}`}>
                        {g.d ? (
                          <Path
                            d={g.d}
                            stroke={d.color}
                            strokeWidth={1.4}
                            strokeDasharray="4 3"
                            vectorEffect="non-scaling-stroke"
                            fill="none"
                            opacity={on ? 1 : 0.45}
                          />
                        ) : null}
                        {g.tail && on ? <Polygon points={arrowHead(g.tail, 0.16)} fill={d.color} /> : null}
                        <Circle
                          cx={from.x}
                          cy={from.y}
                          r={r * 0.75}
                          fill="none"
                          stroke={d.color}
                          strokeWidth={1.2}
                          strokeDasharray="3 3"
                          vectorEffect="non-scaling-stroke"
                          opacity={on ? 1 : 0.55}
                        />
                        {anchors.map((anc, idx) => (
                          <Circle
                            key={idx}
                            cx={fx(anc.x)}
                            cy={fy(anc.y)}
                            r={bend ? 0.11 : 0.085}
                            fill={bend ? d.color : colors.stage}
                            stroke={d.color}
                            strokeWidth={0.03}
                            opacity={selected.size === 0 || on ? 0.95 : 0.35}
                          />
                        ))}
                      </G>
                    );
                  })
                : null}

    </G>
  );
});

/** 댄서 점 + 번호 + 안쪽 하이라이트 + 이름 + 선택 시 시선 화살표 · 4단 높이 점 (React.memo) */
const StageDancers = memo(function StageDancers({
  dancers,
  positions,
  selected,
  fx,
  fy,
  flipX,
  flipped,
  markMode,
}: {
  dancers: Dancer[];
  positions: Record<string, Point>;
  selected: Set<string>;
  fx: CoordFn;
  fy: CoordFn;
  flipX: boolean;
  flipped: boolean;
  markMode: boolean;
}) {
  const r = DANCER_RADIUS;
  return (
    <G>
              {/* 댄서 점 + 번호 + 안쪽 하이라이트 + 이름 + 선택 시 시선 화살표 · 4단 높이 점 */}
              {dancers.map((d, idx) => {
                const p = positions[d.id];
                if (!p) return null;
                const on = selected.has(d.id);
                const px = fx(p.x);
                const py = fy(p.y);
                const num = idx + 1;
                const level = Math.round(p.level || 0);

                return (
                  <G key={d.id} opacity={markMode ? 0.4 : 1}>
                    {/* 웹 .fmDancer__ring: r + 0.07 · 0.03 */}
                    {on ? (
                      <Circle cx={px} cy={py} r={r + 0.07} fill="none" stroke={colors.text} strokeWidth={0.03} />
                    ) : null}
                    <Circle cx={px} cy={py} r={r} fill={d.color} stroke="rgba(0,0,0,0.28)" strokeWidth={0.02} />
                    <Circle
                      cx={px}
                      cy={py}
                      r={r - 0.035}
                      fill="none"
                      stroke="rgba(255,255,255,0.35)"
                      strokeWidth={0.018}
                    />
                    <StageText
                      x={px}
                      y={py + 0.02}
                      fontSize={num >= 10 ? 0.24 : 0.29}
                      fontWeight="700"
                      fill={numberInk(d.color)}
                      textAnchor="middle"
                      alignmentBaseline="central"
                    >
                      {num}
                    </StageText>
                    <StageText x={px} y={py + r + 0.33} fontSize={0.25} fill={colors.text} textAnchor="middle">
                      {d.name}
                    </StageText>
                    {on ? (
                      <G>
                        {(() => {
                          const dir = viewDirOf(p.facing ?? 0, flipX, flipped);
                          const n = { x: -dir.y, y: dir.x };
                          const r0 = r + 0.06;
                          const r1 = r + 0.22;
                          const pts = `${px + dir.x * r1},${py + dir.y * r1} ${px + dir.x * r0 + n.x * 0.1},${py + dir.y * r0 + n.y * 0.1} ${px + dir.x * r0 - n.x * 0.1},${py + dir.y * r0 - n.y * 0.1}`;
                          return <Polygon points={pts} fill="#fff" />;
                        })()}
                        {/* 웹 .fmDancer__lvl: 흰 테두리 0.02 (0.7), 채운 칸은 흰색 */}
                        {[0, 1, 2, 3].map((k) => (
                          <Circle
                            key={k}
                            cx={px + r + 0.3}
                            cy={py + (k - 1.5) * 0.13}
                            r={0.045}
                            fill={k <= level ? "#fff" : "none"}
                            stroke="#fff"
                            strokeWidth={0.02}
                            strokeOpacity={k <= level ? 1 : 0.7}
                          />
                        ))}
                      </G>
                    ) : null}
                  </G>
                );
              })}

    </G>
  );
});

export const Stage = memo(function Stage({
  stage,
  dancers,
  positions,
  ghost = null,
  curves = null,
  nextGhost = null,
  nextFrom = null,
  nextStart = 0,
  nextCurves = null,
  selectedIds,
  view,
  flipped = false,
  mirrored = false,
  editable,
  selectable = true,
  multiSelectMode = false,
  markMode = false,
  selectedMarkId = null,
  beatFlash = false,
  onSelectionChange,
  onDragMove,
  onDragEnd,
  onCurveMove,
  onCurveEnd,
  onCurveLongPress,
  onDancerMenu,
  onStageMenu,
  facingRing = null,
  facingPanel = null,
  onSelectMark,
  onAddMark,
  onMoveMark,
  onMoveMarkEnd,
}: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [distPin, setDistPin] = useState<DistPin>(null);
  // 영역 고르기 상자 (저장 좌표 두 꼭짓점) · 꾹 눌러 영역 고르기가 준비된 자리 (웹 marquee · armedAt)
  const [marquee, setMarquee] = useState<{ a: XY; b: XY } | null>(null);
  const [armedAt, setArmedAt] = useState<XY | null>(null);
  // 방향 원을 잡고 있는 손가락 자리 (저장 좌표, 가운데에서 선을 이어 잡힌 걸 보여 준다)
  const [ringTouch, setRingTouch] = useState<XY | null>(null);
  const [panelSize, setPanelSize] = useState<{ w: number; h: number } | null>(null);

  const viewState = useStageView(view);
  const orient = useOrientAnim(flipped, mirrored);

  const shape = useMemo(() => stageShape(stage) as StageShapeResult, [stage]);
  const b = shape.bounds;
  const { fx, fy, flipX } = useMemo(
    () => makeCoordMap(stage.width, stage.depth, flipped, mirrored),
    [stage.width, stage.depth, flipped, mirrored],
  );

  // 무대 크기 · 뒤집기 · 거울이 바뀌면 처음 화면으로 (웹 layoutKey 그대로)
  const layoutKey = `${b.x0},${b.y0},${b.x1},${b.y1}${flipped ? "f" : ""}${mirrored ? "m" : ""}`;
  const layoutKeyRef = useRef(layoutKey);
  useEffect(() => {
    if (layoutKeyRef.current === layoutKey) return;
    layoutKeyRef.current = layoutKey;
    view.reset();
  }, [layoutKey, view]);

  // 변환 후 view bounds
  const vbX0 = Math.min(fx(b.x0), fx(b.x1));
  const vbY0 = Math.min(fy(b.y0), fy(b.y1));
  const viewW = b.x1 - b.x0 + PAD * 2;
  const viewH = b.y1 - b.y0 + PAD * 2;
  const baseScale = size.w > 0 ? Math.min(size.w / viewW, size.h / viewH) : 0;
  const scale = baseScale * viewState.zoom;
  const offX = (size.w - viewW * scale) / 2 + viewState.x;
  const offY = (size.h - viewH * scale) / 2 + viewState.y;

  // 3D 설정 방향 원: 고른 사람들 가운데 · 모두를 감싸는 반지름 (웹 FormationStage.jsx ring 그대로)
  const ring = useMemo(() => {
    if (!facingRing) return null;
    const pts = facingRing.ids.map((id) => positions[id]).filter(Boolean) as Point[];
    if (pts.length === 0) return null;
    const c = {
      x: pts.reduce((a, q) => a + q.x, 0) / pts.length,
      y: pts.reduce((a, q) => a + q.y, 0) / pts.length,
    };
    const radius = Math.max(0.9, ...pts.map((q) => Math.hypot(q.x - c.x, q.y - c.y) + DANCER_RADIUS + 0.35));
    return { c, radius };
  }, [facingRing, positions]);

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

  const state = useRef<GestureState>({ kind: "none" });
  /** 이번 제스처의 무대 왼쪽 위 화면 자리 (pageX/Y → 무대 안 px) */
  const originRef = useRef<XY>({ x: 0, y: 0 });
  const baseRef = useRef<Record<string, Point> | null>(null);

  const layoutRef = useRef({
    scale,
    baseScale,
    offX,
    offY,
    vbX0,
    vbY0,
    viewW,
    viewH,
    sizeW: size.w,
    sizeH: size.h,
    flipX,
    flipped,
    positions,
    ghost,
    curves,
    nextGhost,
    nextFrom,
    nextCurves,
    stage,
    shape,
    editable,
    selectable,
    multiSelectMode,
    markMode,
    selectedIds,
    dancers,
    ring,
    facingRing,
    view,
  });
  layoutRef.current = {
    scale,
    baseScale,
    offX,
    offY,
    vbX0,
    vbY0,
    viewW,
    viewH,
    sizeW: size.w,
    sizeH: size.h,
    flipX,
    flipped,
    positions,
    ghost,
    curves,
    nextGhost,
    nextFrom,
    nextCurves,
    stage,
    shape,
    editable,
    selectable,
    multiSelectMode,
    markMode,
    selectedIds,
    dancers,
    ring,
    facingRing,
    view,
  };

  const cb = useRef({
    onSelectionChange,
    onDragMove,
    onDragEnd,
    onCurveMove,
    onCurveEnd,
    onCurveLongPress,
    onDancerMenu,
    onSelectMark,
    onAddMark,
    onMoveMark,
    onMoveMarkEnd,
  });
  cb.current = {
    onSelectionChange,
    onDragMove,
    onDragEnd,
    onCurveMove,
    onCurveEnd,
    onCurveLongPress,
    onDancerMenu,
    onSelectMark,
    onAddMark,
    onMoveMark,
    onMoveMarkEnd,
  };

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
  const changedOf = (ne: TouchEventLike): ReadonlyArray<TouchLike> =>
    ne.changedTouches && ne.changedTouches.length > 0 ? ne.changedTouches : [ne];
  const ownTouches = (ne: TouchEventLike): TouchLike[] =>
    (ne.touches ?? []).filter((t) => ownRef.current.has(t.identifier));
  /** 이 뷰를 누른 새 손가락만. iOS 는 같은 순간 다른 뷰에 닿은 손가락도 changedTouches 에 섞어 주므로
   *  targetTouches(이 뷰에 닿은 손가락)와 겹치는 것만 쓴다. 그 밖(웹 · 안드로이드)은 changedTouches 그대로 */
  const grantTouches = (ne: TouchEventLike): ReadonlyArray<TouchLike> => {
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
    for (const [id, q] of Object.entries(layoutRef.current.positions)) {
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
    const marksAt = distanceMarks(L.stage) as {
      xs: { x: number; label: number; key: string }[];
      ys: { y: number; label: number }[];
    };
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
    if (!L.editable || !cb.current.onCurveMove) return null;
    let best: CurveHit | null = null;
    let bestD = 0.45;

    const scan = (
      which: CurveWhich,
      fromMap: Record<string, Point> | null | undefined,
      toMap: Record<string, Point> | null | undefined,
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

    scan("prev", L.ghost, L.positions, L.curves);
    if (!L.nextFrom) scan("next", L.positions, L.nextGhost, L.nextCurves);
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
    if (s.kind === "dancer" && s.moved && s.canDrag) cb.current.onDragEnd();
    if (s.kind === "curve" && s.moved) cb.current.onCurveEnd?.();
    if (s.kind === "mark" && s.moved) cb.current.onMoveMarkEnd?.();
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
  const startPinch = (touches: ReadonlyArray<TouchLike>) => {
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

  const updatePinch = (touches: ReadonlyArray<TouchLike>) => {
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
    cb.current.onSelectionChange(next);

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
    if (cb.current.onDancerMenu) {
      g.timer = setTimeout(() => {
        g.timer = null;
        if (state.current !== g || g.moved) return;
        g.longPressed = true;
        buzz();
        cb.current.onDancerMenu?.(g.ids.length > 0 ? g.ids : [dancerId], page.x, page.y);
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
        cb.current.onCurveLongPress?.(g.which, g.dancerId, g.twoPoint);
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
      if (!s.additive) cb.current.onSelectionChange([]);
      return;
    }

    if (s.kind === "marquee") {
      setMarquee(null);
      const L = layoutRef.current;
      const x0 = Math.min(s.startStage.x, s.current.x);
      const x1 = Math.max(s.startStage.x, s.current.x);
      const y0 = Math.min(s.startStage.y, s.current.y);
      const y1 = Math.max(s.startStage.y, s.current.y);
      const inside = L.dancers
        .filter((d) => {
          const q = L.positions[d.id];
          return q && q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
        })
        .map((d) => d.id);
      const next = s.additive ? [...L.selectedIds, ...inside.filter((id) => !L.selectedIds.includes(id))] : inside;
      cb.current.onSelectionChange(next);
      return;
    }

    if (s.kind === "mark") {
      if (s.moved) {
        cb.current.onMoveMarkEnd?.();
      } else if (s.markId) {
        cb.current.onSelectMark?.(s.markId);
      } else {
        cb.current.onAddMark?.(s.startPoint);
      }
      return;
    }

    if (s.kind === "curve") {
      if (s.moved) cb.current.onCurveEnd?.();
      return;
    }

    if (s.kind === "dancer") {
      if (s.longPressed) return;
      if (s.moved && s.canDrag) cb.current.onDragEnd();
      else if (!s.moved && s.narrowOnTap) cb.current.onSelectionChange([s.dancerId]);
    }
  };

  // 웹 빌드의 마우스: 휠로 옮기기 · 확대, 오른쪽 버튼으로 메뉴 (웹 onWheel · onContextMenu)
  const touchRef = useRef<ComponentRef<typeof View>>(null);
  useStageMouse(touchRef, {
    panBy: (dx, dy) => {
      const v = view.get();
      view.set({ ...v, x: v.x + dx, y: v.y + dy });
    },
    zoomAt: (factor, x, y) => {
      const L = layoutRef.current;
      const v = view.get();
      const zoom = clampStageZoom(v.zoom * factor);
      const from = L.baseScale * v.zoom;
      const to = L.baseScale * zoom;
      if (from <= 0 || zoom === v.zoom) return;
      const ux = (x - v.x - (L.sizeW - L.viewW * from) / 2) / from;
      const uy = (y - v.y - (L.sizeH - L.viewH * from) / 2) / from;
      view.set({ zoom, x: x - ux * to - (L.sizeW - L.viewW * to) / 2, y: y - uy * to - (L.sizeH - L.viewH * to) / 2 });
    },
    context: (x, y, pageX, pageY) => {
      if (markMode) return;
      const p = toStage(x, y);
      const hit = selectable ? hitTestDancer(p) : null;
      if (!hit) return onStageMenu?.(p, pageX, pageY);
      if (!onDancerMenu) return;
      const ids = selectedIds.includes(hit.id) ? selectedIds : [hit.id];
      if (ids !== selectedIds) onSelectionChange(ids);
      onDancerMenu(ids, pageX, pageY);
    },
  });

  // 한 번만 만든다 (useRef(PanResponder.create(...)) 는 그릴 때마다 새로 만들어 버림)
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
          cb.current.onMoveMark?.(s.markId, {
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
            cb.current.onCurveMove?.(s.which, s.dancerId, nextBend);
          } else {
            const mid = lerpPoint(s.a, s.b, 0.5);
            cb.current.onCurveMove?.(s.which, s.dancerId, { dx: nextAnchor.x - mid.x, dy: nextAnchor.y - mid.y });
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
          const base =
            baseRef.current ?? Object.fromEntries(s.ids.filter((id) => L.positions[id]).map((id) => [id, { ...L.positions[id] }]));
          baseRef.current = base;
          const moves: Record<string, Point> = {};
          for (const id of s.ids) {
            const o = base[id];
            if (o) moves[id] = { ...o, x: o.x + dx, y: o.y + dy };
          }
          cb.current.onDragMove(moves, s.dancerId);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setSize((prev) => (Math.abs(prev.w - w) < 0.5 && Math.abs(prev.h - h) < 0.5 ? prev : { w, h }));
  };

  const onPanelLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setPanelSize((prev) => (prev && Math.abs(prev.w - w) < 0.5 && Math.abs(prev.h - h) < 0.5 ? prev : { w, h }));
  };

  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const showCurveHandles = editable && !markMode && Boolean(onCurveMove);

  const toView = (pt: XY) => ({ x: fx(pt.x), y: fy(pt.y) });

  const viewDir = (deg: number) => viewDirOf(deg, flipX, flipped);

  // 3D 설정 창 자리: 방향 원 둘레 (무대 안 px)
  const panelPos =
    ring && panelSize && scale > 0
      ? (() => {
          const cv = toView(ring.c);
          const cx = offX + (cv.x + PAD - vbX0) * scale;
          const cy = offY + (cv.y + PAD - vbY0) * scale;
          const rr = ring.radius * scale;
          return placePanel(panelSize, size, { x0: cx - rr, y0: cy - rr, x1: cx + rr, y1: cy + rr });
        })()
      : null;

  return (
    <View style={styles.wrap} onLayout={onLayout}>
      <View ref={touchRef} style={[StyleSheet.absoluteFill, WEB_NO_SELECT]} {...responder.panHandlers}>
        <Animated.View style={[StyleSheet.absoluteFill, orient]} pointerEvents="none">
          {scale > 0 ? (
            <Svg width={size.w} height={size.h} pointerEvents="none">
              <G transform={`translate(${offX} ${offY}) scale(${scale}) translate(${PAD - vbX0} ${PAD - vbY0})`}>
                {/* 정적 무대 배경 레이어 (메모이제이션) */}
                <StageBackground
                  stage={stage}
                  shape={shape}
                  flipped={flipped}
                  mirrored={mirrored}
                  beatFlash={beatFlash}
                  markMode={markMode}
                  selectedMarkId={selectedMarkId}
                  distPin={distPin}
                />

                {/* 이전 · 다음 대형 동선 (메모: 화면 이동 · 확대 · 영역 상자 프레임에는 다시 그리지 않는다) */}
                <StagePaths
                  dancers={dancers}
                  positions={positions}
                  ghost={ghost}
                  curves={curves}
                  nextGhost={nextGhost}
                  nextFrom={nextFrom}
                  nextStart={nextStart}
                  nextCurves={nextCurves}
                  selected={selected}
                  fx={fx}
                  fy={fy}
                  markMode={markMode}
                  showCurveHandles={showCurveHandles}
                />

                {/* 꾹 눌러 영역 고르기 준비 표시 · 영역 상자 (웹 .fmStage__armed · .fmStage__marquee) */}
                {armedAt ? (
                  <Circle
                    cx={fx(armedAt.x)}
                    cy={fy(armedAt.y)}
                    r={0.4}
                    fill={ACCENT_FILL_15}
                    stroke={colors.accent}
                    strokeWidth={0.04}
                  />
                ) : null}
                {marquee
                  ? (() => {
                      const a = toView(marquee.a);
                      const c = toView(marquee.b);
                      return (
                        <Rect
                          x={Math.min(a.x, c.x)}
                          y={Math.min(a.y, c.y)}
                          width={Math.abs(a.x - c.x)}
                          height={Math.abs(a.y - c.y)}
                          fill={ACCENT_FILL_12}
                          stroke={colors.accent}
                          strokeWidth={1 / scale}
                          strokeDasharray={`${4 / scale} ${3 / scale}`}
                        />
                      );
                    })()
                  : null}

                {/* 댄서 (메모) */}
                <StageDancers
                  dancers={dancers}
                  positions={positions}
                  selected={selected}
                  fx={fx}
                  fy={fy}
                  flipX={flipX}
                  flipped={flipped}
                  markMode={markMode}
                />

                {/* 3D 설정 방향 원: 돌려서 45° 단위 방향 (웹 .fmFacingRing 그대로, 사람 위에) */}
                {ring && facingRing
                  ? (() => {
                      const cv = toView(ring.c);
                      const dir = viewDir(facingRing.facing ?? 0);
                      const hx = cv.x + dir.x * ring.radius;
                      const hy = cv.y + dir.y * ring.radius;
                      const active = Boolean(ringTouch);
                      const finger = ringTouch ? toView(ringTouch) : null;
                      return (
                        <G>
                          <Circle
                            cx={cv.x}
                            cy={cv.y}
                            r={ring.radius}
                            fill="none"
                            stroke="#fff"
                            strokeWidth={active ? 0.07 : 0.04}
                            strokeOpacity={active ? 1 : 0.85}
                          />
                          {finger ? (
                            <>
                              <Line
                                x1={cv.x}
                                y1={cv.y}
                                x2={finger.x}
                                y2={finger.y}
                                stroke="#fff"
                                strokeWidth={0.04}
                                strokeDasharray="0.12 0.08"
                              />
                              <Circle
                                cx={finger.x}
                                cy={finger.y}
                                r={0.13}
                                fill="#fff"
                                fillOpacity={0.35}
                                stroke="#fff"
                                strokeWidth={0.03}
                              />
                            </>
                          ) : null}
                          {Array.from({ length: 8 }, (_, k) => {
                            const t = viewDir(k * 45);
                            return (
                              <Circle
                                key={k}
                                cx={cv.x + t.x * ring.radius}
                                cy={cv.y + t.y * ring.radius}
                                r={0.06}
                                fill="#fff"
                                fillOpacity={0.6}
                              />
                            );
                          })}
                          <Line x1={cv.x} y1={cv.y} x2={hx} y2={hy} stroke="#fff" strokeWidth={0.03} strokeOpacity={0.6} />
                          <Circle
                            cx={hx}
                            cy={hy}
                            r={active ? 0.24 : 0.17}
                            fill="#fff"
                            fillOpacity={facingRing.facing == null ? 0.5 : 1}
                          />
                        </G>
                      );
                    })()
                  : null}
              </G>
            </Svg>
          ) : null}
        </Animated.View>
      </View>

      {/* PC/패드: 몸 높이 창은 방향 원 둘레 (원 · 사람을 가리지 않게, 웹 .fmFacingPanel) */}
      {ring && facingPanel && scale > 0 ? (
        <View style={[styles.panel, panelPos ? { left: panelPos.left, top: panelPos.top } : styles.panelHidden]}>
          {/* 크기만 잰다: 바깥 상자를 옮겨도 안쪽 크기는 그대로라 onLayout 이 다시 불리지 않는다 */}
          <View onLayout={onPanelLayout}>{facingPanel}</View>
        </View>
      ) : null}
    </View>
  );
});

/** 앞뒤 회전 · 좌우 반전 전환 (웹 12-selection.css .fmStage--animRot · --animMir): 뒤집히기 전 모습에서 제자리로 */
function useOrientAnim(flipped: boolean, mirrored: boolean) {
  const [a] = useState(() => new Animated.Value(1));
  const last = useRef({ flipped, mirrored });
  const [kind, setKind] = useState<"rot" | "mir" | null>(null);
  // 새 방향을 처음 그리는 순간부터 돌아간 모습이어야 깜빡이지 않는다 → 화면에 올리기 전에 되감는다
  useLayoutEffect(() => {
    const was = last.current;
    if (was.flipped === flipped && was.mirrored === mirrored) return undefined;
    const next = was.flipped !== flipped ? "rot" : "mir";
    last.current = { flipped, mirrored };
    setKind(next);
    a.setValue(0);
    const run = Animated.timing(a, {
      toValue: 1,
      duration: next === "rot" ? 500 : 450,
      easing: Easing.bezier(0.3, 0.7, 0.2, 1),
      useNativeDriver: Platform.OS !== "web",
    });
    run.start(({ finished }) => finished && setKind(null));
    return () => run.stop();
  }, [a, flipped, mirrored]);
  return useMemo(() => {
    if (kind === "rot") return { transform: [{ rotate: a.interpolate({ inputRange: [0, 1], outputRange: ["-180deg", "0deg"] }) }] };
    if (kind === "mir") return { transform: [{ scaleX: a.interpolate({ inputRange: [0, 1], outputRange: [-1, 1] }) }] };
    return null;
  }, [a, kind]);
}

/** 웹(react-native-web)에서 끄는 동안 글자 선택 · 브라우저 스크롤/확대를 막는다 (웹 .fmStage touch-action: none) */
const WEB_NO_SELECT =
  Platform.OS === "web" ? ({ touchAction: "none", userSelect: "none" } as unknown as ViewStyle) : null;

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  panel: { position: "absolute", zIndex: 4 },
  panelHidden: { left: 0, top: 0, opacity: 0 },
});
