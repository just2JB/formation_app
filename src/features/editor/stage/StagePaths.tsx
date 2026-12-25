import { memo } from "react";
import { StyleSheet } from "react-native";
import Svg, { Circle, G, Path, Polygon } from "react-native-svg";
import { colors } from "@/lib/theme";
import { DANCER_RADIUS, curveAnchors, curveControls } from "@/model/formationModel";
import type { StageFrames } from "@/model/stageFrames";
import type { CurveBend, Curves, Dancer, Point, Positions, XY } from "@/model/types";
import { PATH_TRIM, arrowHead, curveGeometry } from "./geometry";
import type { CoordFn } from "./types";
import { useSlowStageFrame } from "./useStageFrame";

/** 이동 중 지나온 동선을 지우는 간격. 안드로이드는 선 하나만 바뀌어도 그림 전체를 다시 그린다 */
const TRAIL_MS = 66;

type PathProps = {
  dancers: Dancer[];
  positions: Positions;
  ghost: Positions | null;
  curves: Curves | null;
  nextGhost: Positions | null;
  nextFrom: Positions | null;
  passed: number;
  nextCurves: Curves | null;
  selected: Set<string>;
  fx: CoordFn;
  fy: CoordFn;
  showCurveHandles: boolean;
};

/** 동선 그림 한 장. 자리가 바뀌는 동안에는 띄엄띄엄 다시 그린다 */
export const TrailLayer = memo(function TrailLayer({
  frames,
  place,
  width,
  height,
  ...rest
}: Omit<PathProps, "positions" | "passed"> & { frames: StageFrames; place: string; width: number; height: number }) {
  const { positions, passed } = useSlowStageFrame(frames, TRAIL_MS);
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
      <G transform={place}>
        <StagePaths {...rest} positions={positions} passed={passed} />
      </G>
    </Svg>
  );
});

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
  passed,
  nextCurves,
  selected,
  fx,
  fy,
  showCurveHandles,
}: PathProps) {
  const r = DANCER_RADIUS;
  const toView = (pt: XY) => ({ x: fx(pt.x), y: fy(pt.y) });
  const viewControls = (a: Point, bPt: Point, bend?: CurveBend | null) => {
    const [c1, c2] = curveControls(a, bPt, bend) as [XY, XY];
    return [toView(c1), toView(c2)] as [XY, XY];
  };
  return (
    <G>
      {/* 다음 대형 예고 & 이동 중 남은 동선 (웹 FormationStage.jsx nextPaths 그대로) */}
      {nextGhost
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
              nextFrom ? passed : 0,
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
      {ghost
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
