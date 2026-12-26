import { memo, useMemo } from "react";
import { Circle, G, Line, Polygon, Rect } from "react-native-svg";
import { colors } from "@/lib/theme";
import { distanceMarks, gridXs, gridYs, markObject, stageOutline } from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { StageSpec, XY } from "@/model/types";
import { makeCoordMap } from "./geometry";
import { MarkGlyph } from "./MarkGlyph";
import { StageText } from "./StageText";
import type { CoordFn, DistPin, DistanceMarks, StageShapeResult } from "./types";

/** 무대 바깥 테두리의 꼭짓점들 (화면 방향) */
export const outlinePoints = (shape: StageShapeResult, fx: CoordFn, fy: CoordFn) =>
  (stageOutline(shape) as XY[]).map((p) => `${fx(p.x)},${fy(p.y)}`).join(" ");

/**
 * 정적 무대 배경 레이어 (React.memo):
 * 바닥 · 본무대 테두리 · 격자선 · 가운데 점선 · 거리 눈금 · 강조선 · 관객/크기 라벨 · 마킹
 * 댄서 드래그/재생/점프 프레임에는 절대 다시 그리지 않는다 (Expo Go 렉 방지 핵심).
 */
export const StageBackground = memo(function StageBackground({
  stage,
  shape,
  flipped,
  mirrored,
  markMode,
  selectedMarkId,
  distPin,
}: {
  stage: StageSpec;
  shape: StageShapeResult;
  flipped: boolean;
  mirrored: boolean;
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
    const outline = outlinePoints(shape, fx, fy);
    const xs = gridXs(stage, b.x0, b.x1) as number[];
    const ys = gridYs(stage, b.y0, b.y1) as number[];
    const marksAt = distanceMarks(stage) as DistanceMarks;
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

  const sizeLabel = [
    t("{width} × {depth}칸", { width: stage.width, depth: stage.depth }),
    stage.thrust && t("돌출 {width}×{depth}칸", { width: stage.thrust.width, depth: stage.thrust.depth }),
    mirrored && t("좌우 반전#상태"),
  ]
    .filter(Boolean)
    .join(" · ");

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
        stroke={colors.stageOutline}
        strokeWidth={0.03}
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
        {t("관객")}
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
