import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Platform, StyleSheet, View, type LayoutChangeEvent, type ViewStyle } from "react-native";
import Svg, { Circle, G, Polygon, Rect } from "react-native-svg";
import { useBoxSize } from "@/lib/hooks/useBoxSize";
import { colors } from "@/lib/theme";
import { DANCER_RADIUS, stageShape } from "@/model/formationModel";
import type { StageFrames } from "@/model/stageFrames";
import type { Curves, Dancer, Point, Positions, StageSpec, XY } from "@/model/types";
import { BendSpot } from "./BendSpot";
import { CoachLayer } from "./CoachLayer";
import { DancerLayer } from "./DancerLayer";
import { FacingRingView } from "./FacingRingView";
import { PAD, makeCoordMap } from "./geometry";
import { placePanel } from "./placePanel";
import { StageBackground, outlinePoints } from "./StageBackground";
import type { StageHandlers } from "./stageGestures";
import { TrailLayer } from "./StagePaths";
import { useStageView, type StageViewStore } from "./stageView";
import type { CoordFn, FacingRing, StageShapeResult } from "./types";
import { useOrientAnim } from "./useOrientAnim";
import { useFlash, useStageFrame, type Flash } from "./useStageFrame";
import { useStageGestures } from "./useStageGestures";

type Props = StageHandlers & {
  stage: StageSpec;
  dancers: Dancer[];
  /** 보일 자리. 재생 · 이동 중에는 무대를 다시 그리지 않고 점만 옮기도록 무대가 직접 구독한다 */
  frames: StageFrames;
  /** 이전 대형 자리: 흐리게 + 동선 */
  ghost?: Positions | null;
  curves?: Curves | null;
  /** 다음 대형 자리 (또는 이동 중 도착 자리): 흐리게 + 이동할 동선 */
  nextGhost?: Positions | null;
  /** 이동 중일 때 출발 대형 위치 (지나간 앞부분은 frames 의 passed 로 잘라냄) */
  nextFrom?: Positions | null;
  nextCurves?: Curves | null;
  selectedIds: string[];
  /** 화면 이동 · 확대 (핀치 · 빈 곳 끌기 · 줌 버튼이 함께 쓰는 저장소) */
  view: StageViewStore;
  /** 관객이 아니라 춤추는 쪽에서 보기 (위아래 · 좌우 180° 뒤집기) */
  flipped?: boolean;
  /** 연습실 거울 모드 (좌우 반전, 저장 좌표는 그대로) */
  mirrored?: boolean;
  editable: boolean;
  /** 사람을 고를 수 있다 (도우미가 안내할 때) */
  pickable?: boolean;
  /** 다중 선택 모드: 누를 때마다 더하기/빼기, 영역 고르기도 더하기 */
  multiSelectMode?: boolean;
  /** 마킹 · 사물 편집 모드 */
  markMode?: boolean;
  selectedMarkId?: string | null;
  /** 1박 테두리 깜빡임 */
  flash?: Flash | null;
  /** 3D 설정: 고른 사람들 둘레 방향 원 */
  facingRing?: FacingRing | null;
  /** PC/패드: 방향 원 둘레에 띄우는 몸 높이 창 (폰은 null, 아래 메뉴에) */
  facingPanel?: ReactNode;
};

/** 영역 고르기 · 꾹 누름 표시 색 (편집 화면 accent = 글자색) */
const ACCENT_FILL_12 = "rgba(242, 242, 243, 0.12)";
const ACCENT_FILL_15 = "rgba(242, 242, 243, 0.15)";

/**
 * 평면 무대. 바뀌는 때가 다른 것끼리 겹쳐 그린다: 바닥 · 격자(확대할 때만) → 동선(대형이 바뀔 때, 이동 중 띄엄띄엄) →
 * 점(네이티브가 직접 옮긴다) → 방향 원. 안드로이드는 Svg 안의 하나만 바뀌어도 그림 전체를 다시 그리므로 한 장에 두지 않는다.
 */
export const Stage = memo(function Stage({
  stage,
  dancers,
  frames,
  ghost = null,
  curves = null,
  nextGhost = null,
  nextFrom = null,
  nextCurves = null,
  selectedIds,
  view,
  flipped = false,
  mirrored = false,
  editable,
  pickable = false,
  multiSelectMode = false,
  markMode = false,
  selectedMarkId = null,
  flash = null,
  facingRing = null,
  facingPanel = null,
  ...handlers
}: Props) {
  const { size, box } = useBoxSize();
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
  const ringPositions = useStageFrame(facingRing ? frames : null)?.positions;
  const ring = useMemo(() => {
    if (!facingRing || !ringPositions) return null;
    const pts = facingRing.ids.map((id) => ringPositions[id]).filter(Boolean) as Point[];
    if (pts.length === 0) return null;
    const c = {
      x: pts.reduce((a, q) => a + q.x, 0) / pts.length,
      y: pts.reduce((a, q) => a + q.y, 0) / pts.length,
    };
    const radius = Math.max(0.9, ...pts.map((q) => Math.hypot(q.x - c.x, q.y - c.y) + DANCER_RADIUS + 0.35));
    return { c, radius };
  }, [facingRing, ringPositions]);

  const { touchRef, pan, distPin, marquee, armedAt, ringTouch } = useStageGestures(
    {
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
      frames,
      ghost,
      curves,
      nextGhost,
      nextFrom,
      nextCurves,
      stage,
      shape,
      editable,
      multiSelectMode,
      markMode,
      selectedIds,
      dancers,
      ring,
      facingRing,
      view,
    },
    handlers,
  );

  const onPanelLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setPanelSize((prev) => (prev && Math.abs(prev.w - w) < 0.5 && Math.abs(prev.h - h) < 0.5 ? prev : { w, h }));
  };

  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const toView = (pt: XY) => ({ x: fx(pt.x), y: fy(pt.y) });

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

  /** 저장 좌표를 무대 칸의 px 로 */
  const toPx = useCallback(
    (p: XY) => ({ x: offX + (fx(p.x) + PAD - vbX0) * scale, y: offY + (fy(p.y) + PAD - vbY0) * scale }),
    [fx, fy, offX, offY, scale, vbX0, vbY0],
  );
  const place = `translate(${offX} ${offY}) scale(${scale}) translate(${PAD - vbX0} ${PAD - vbY0})`;
  const sheet = { width: size.w, height: size.h, place };

  return (
    <View {...box} style={styles.wrap}>
      <View ref={touchRef} style={[StyleSheet.absoluteFill, WEB_NO_SELECT]} {...pan}>
        <Animated.View style={[StyleSheet.absoluteFill, orient]} pointerEvents="none">
          {scale > 0 ? (
            <>
              <Sheet {...sheet}>
                <StageBackground
                  stage={stage}
                  shape={shape}
                  flipped={flipped}
                  mirrored={mirrored}
                  markMode={markMode}
                  selectedMarkId={selectedMarkId}
                  distPin={distPin}
                />
              </Sheet>
              {flash ? <FlashOutline flash={flash} shape={shape} fx={fx} fy={fy} {...sheet} /> : null}

              {/* 이전 · 다음 대형 동선 */}
              {(ghost || nextGhost) && !markMode ? (
                <TrailLayer
                  frames={frames}
                  dancers={dancers}
                  ghost={ghost}
                  curves={curves}
                  nextGhost={nextGhost}
                  nextFrom={nextFrom}
                  nextCurves={nextCurves}
                  selected={selected}
                  fx={fx}
                  fy={fy}
                  showCurveHandles={editable && Boolean(handlers.onCurveMove)}
                  {...sheet}
                />
              ) : null}

              {/* 꾹 눌러 영역 고르기 준비 표시 · 영역 상자 (웹 .fmStage__armed · .fmStage__marquee) */}
              {armedAt || marquee ? (
                <Sheet {...sheet}>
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
                  {marquee ? <Marquee a={toView(marquee.a)} b={toView(marquee.b)} px={1 / scale} /> : null}
                </Sheet>
              ) : null}

              <DancerLayer
                dancers={dancers}
                frames={frames}
                selected={selected}
                fx={fx}
                fy={fy}
                flipX={flipX}
                flipped={flipped}
                markMode={markMode}
                pickable={pickable}
                baseScale={baseScale}
                zoom={viewState.zoom}
                offX={offX}
                offY={offY}
                left={vbX0 - PAD}
                top={vbY0 - PAD}
                width={size.w}
                height={size.h}
              />

              {pickable ? (
                <CoachLayer
                  stage={stage}
                  dancers={dancers}
                  frames={frames}
                  gripped={armedAt != null || marquee != null}
                  toPx={toPx}
                  unit={scale}
                  width={size.w}
                  height={size.h}
                />
              ) : null}

              {editable && (ghost || nextGhost) ? (
                <BendSpot
                  frames={frames}
                  ghost={ghost}
                  curves={curves}
                  nextGhost={nextGhost}
                  nextFrom={nextFrom}
                  nextCurves={nextCurves}
                  toPx={toPx}
                  unit={scale}
                  width={size.w}
                  height={size.h}
                />
              ) : null}

              {ring && facingRing ? (
                <Sheet {...sheet}>
                  <FacingRingView
                    center={toView(ring.c)}
                    radius={ring.radius}
                    facing={facingRing.facing}
                    finger={ringTouch ? toView(ringTouch) : null}
                    flipX={flipX}
                    flipped={flipped}
                  />
                </Sheet>
              ) : null}
            </>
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

type SheetProps = { width: number; height: number; place: string };

/** 무대 좌표(m)로 그리는 투명한 그림 한 장 */
function Sheet({ width, height, place, children }: SheetProps & { children: ReactNode }) {
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <G transform={place}>{children}</G>
    </Svg>
  );
}

/** 1박 테두리 깜빡임: 늘 그려 두고 보였다 숨겼다만 한다 */
const FlashOutline = memo(function FlashOutline({
  flash,
  shape,
  fx,
  fy,
  ...sheet
}: SheetProps & { flash: Flash; shape: StageShapeResult; fx: CoordFn; fy: CoordFn }) {
  const on = useFlash(flash);
  return (
    <View style={[StyleSheet.absoluteFill, { opacity: on ? 1 : 0 }]}>
      <Sheet {...sheet}>
        <Polygon points={outlinePoints(shape, fx, fy)} fill="none" stroke={colors.text} strokeWidth={0.09} />
      </Sheet>
    </View>
  );
});

function Marquee({ a, b, px }: { a: XY; b: XY; px: number }) {
  return (
    <Rect
      x={Math.min(a.x, b.x)}
      y={Math.min(a.y, b.y)}
      width={Math.abs(a.x - b.x)}
      height={Math.abs(a.y - b.y)}
      fill={ACCENT_FILL_12}
      stroke={colors.accent}
      strokeWidth={px}
      strokeDasharray={`${4 * px} ${3 * px}`}
    />
  );
}

/** 웹(react-native-web)에서 끄는 동안 글자 선택 · 브라우저 스크롤/확대를 막는다 (웹 .fmStage touch-action: none) */
const WEB_NO_SELECT =
  Platform.OS === "web" ? ({ touchAction: "none", userSelect: "none" } as unknown as ViewStyle) : null;

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  panel: { position: "absolute", zIndex: 4 },
  panelHidden: { left: 0, top: 0, opacity: 0 },
});
