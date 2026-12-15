import { useMemo, useRef, useState } from "react";
import { PanResponder, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import Svg, { Circle, G, Line, Path, Polygon, Rect, Text as SvgText } from "react-native-svg";
import { colors } from "@/lib/theme";
import {
  DANCER_RADIUS,
  curveControls,
  distanceMarks,
  gridXs,
  gridYs,
  stageOutline,
  stageShape,
} from "@/model/formationModel";

export type Point = { x: number; y: number; facing?: number; level?: number };
export type Dancer = { id: string; name: string; color: string };
export type StageSpec = { width: number; depth: number; marks?: { id: string; x: number; y: number; shape: string; color: string; rot?: number }[] };

type Props = {
  stage: StageSpec;
  dancers: Dancer[];
  positions: Record<string, Point>;
  /** 이전 대형 자리: 흐리게 + 동선 */
  ghost?: Record<string, Point> | null;
  curves?: Record<string, { dx: number; dy: number; dx2?: number; dy2?: number }> | null;
  selectedIds: string[];
  /** 관객이 아니라 춤추는 쪽에서 보기 (위아래 · 좌우 뒤집기) */
  flipped?: boolean;
  editable: boolean;
  onSelect: (id: string | null) => void;
  /** 드래그 중: 아직 기록하지 않는 위치 */
  onDragMove: (moves: Record<string, Point>) => void;
  onDragEnd: () => void;
};

const PAD = 0.6;

export function Stage({ stage, dancers, positions, ghost, curves, selectedIds, flipped = false, editable, onSelect, onDragMove, onDragEnd }: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const shape = useMemo(() => stageShape(stage), [stage]);
  const b = shape.bounds;
  const viewW = b.x1 - b.x0 + PAD * 2;
  const viewH = b.y1 - b.y0 + PAD * 2;
  const scale = size.w > 0 ? Math.min(size.w / viewW, size.h / viewH) : 0;
  const offX = (size.w - viewW * scale) / 2;
  const offY = (size.h - viewH * scale) / 2;

  // 무대 좌표 → 그림 좌표 (뒤집기 포함)
  const fx = (x: number) => (flipped ? b.x1 + b.x0 - x : x);
  const fy = (y: number) => (flipped ? b.y1 + b.y0 - y : y);

  const state = useRef({ dragId: null as string | null, start: { x: 0, y: 0 }, origin: { x: 0, y: 0 }, moved: false });
  const layoutRef = useRef({ scale, offX, offY, b, flipped, positions, editable, selectedIds });
  layoutRef.current = { scale, offX, offY, b, flipped, positions, editable, selectedIds };

  /** 화면 안 위치(px) → 무대 좌표 */
  const toStage = (lx: number, ly: number) => {
    const L = layoutRef.current;
    const sx = (lx - L.offX) / L.scale + L.b.x0 - PAD;
    const sy = (ly - L.offY) / L.scale + L.b.y0 - PAD;
    return { x: L.flipped ? L.b.x1 + L.b.x0 - sx : sx, y: L.flipped ? L.b.y1 + L.b.y0 - sy : sy };
  };

  const hitTest = (p: { x: number; y: number }) => {
    let best: string | null = null;
    let bestD = DANCER_RADIUS * 2.2; // 손가락이라 넉넉히
    for (const [id, q] of Object.entries(layoutRef.current.positions)) {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d < bestD) {
        bestD = d;
        best = id;
      }
    }
    return best;
  };

  const handlers = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        const { locationX, locationY } = e.nativeEvent;
        const p = toStage(locationX, locationY);
        const id = hitTest(p);
        state.current = { dragId: id, start: p, origin: id ? { ...layoutRef.current.positions[id] } : p, moved: false };
      },
      onPanResponderMove: (_e, g) => {
        const s = state.current;
        if (!s.dragId || !layoutRef.current.editable) return;
        const L = layoutRef.current;
        if (!s.moved && Math.hypot(g.dx, g.dy) < 4) return;
        s.moved = true;
        const sign = L.flipped ? -1 : 1;
        const dx = (g.dx / L.scale) * sign;
        const dy = (g.dy / L.scale) * sign;
        // 고른 여러 명 중 한 명을 끌면 같이 움직인다
        const group = L.selectedIds.includes(s.dragId) ? L.selectedIds : [s.dragId];
        const base = baseRef.current ?? Object.fromEntries(group.map((id) => [id, { ...L.positions[id] }]));
        baseRef.current = base;
        const moves: Record<string, Point> = {};
        for (const id of group) {
          const o = base[id];
          if (o) moves[id] = { ...o, x: o.x + dx, y: o.y + dy };
        }
        onDragMoveRef.current(moves);
      },
      onPanResponderRelease: () => {
        const s = state.current;
        baseRef.current = null;
        if (s.moved) {
          onDragEndRef.current();
          if (s.dragId && !layoutRef.current.selectedIds.includes(s.dragId)) onSelectRef.current(s.dragId);
        } else {
          onSelectRef.current(s.dragId);
        }
        state.current.dragId = null;
      },
      onPanResponderTerminate: () => {
        baseRef.current = null;
        if (state.current.moved) onDragEndRef.current();
        state.current.dragId = null;
      },
    }),
  ).current;

  const baseRef = useRef<Record<string, Point> | null>(null);
  const onDragMoveRef = useRef(onDragMove);
  onDragMoveRef.current = onDragMove;
  const onDragEndRef = useRef(onDragEnd);
  onDragEndRef.current = onDragEnd;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

  const outline = stageOutline(shape)
    .map((p: Point) => `${fx(p.x)},${fy(p.y)}`)
    .join(" ");
  const floor = shape.floor;
  const xs: number[] = gridXs(stage, b.x0, b.x1);
  const ys: number[] = gridYs(stage, b.y0, b.y1);
  const marksNums = distanceMarks(stage);
  const selected = new Set(selectedIds);
  const r = DANCER_RADIUS;
  const labelSize = Math.max(0.22, r * 0.9);

  return (
    <View style={styles.wrap} onLayout={onLayout} {...handlers.panHandlers}>
      {scale > 0 ? (
        <Svg width={size.w} height={size.h} pointerEvents="none">
          <G transform={`translate(${offX} ${offY}) scale(${scale}) translate(${PAD - b.x0} ${PAD - b.y0})`}>
            {floor ? (
              <Rect
                x={Math.min(fx(floor.x0), fx(floor.x1))}
                y={Math.min(fy(floor.y0), fy(floor.y1))}
                width={floor.x1 - floor.x0}
                height={floor.y1 - floor.y0}
                fill={colors.floor}
              />
            ) : null}
            <Polygon points={outline} fill={colors.stage} stroke={colors.stageLine} strokeWidth={0.04} />
            {xs.map((x) => (
              <Line key={`gx${x}`} x1={fx(x)} y1={fy(b.y0)} x2={fx(x)} y2={fy(b.y1)} stroke={colors.stageLine} strokeWidth={x === stage.width / 2 ? 0.035 : 0.015} />
            ))}
            {ys.map((y) => (
              <Line key={`gy${y}`} x1={fx(b.x0)} y1={fy(y)} x2={fx(b.x1)} y2={fy(y)} stroke={colors.stageLine} strokeWidth={0.015} />
            ))}
            {marksNums.xs.map((m: { x: number; label: number; key: string }) => (
              <SvgText key={`nx${m.key}`} x={fx(m.x)} y={fy(stage.depth) + (flipped ? -0.12 : 0.32)} fontSize={0.24} fill={colors.textMuted} textAnchor="middle">
                {m.label}
              </SvgText>
            ))}
            {(stage.marks ?? []).map((m) => (
              <G key={m.id} transform={`translate(${fx(m.x)} ${fy(m.y)}) rotate(${m.rot || 0})`} opacity={0.85}>
                <MarkGlyph shape={m.shape} color={m.color} />
              </G>
            ))}
            {/* 관객 쪽 표시 */}
            <SvgText
              x={fx(stage.width / 2)}
              y={flipped ? fy(b.y1) - 0.25 : fy(b.y1) + PAD * 0.75}
              fontSize={0.26}
              fill={colors.textMuted}
              textAnchor="middle"
            >
              {flipped ? "" : "관객"}
            </SvgText>
            {ghost
              ? dancers.map((d) => {
                  const a = ghost[d.id];
                  const p = positions[d.id];
                  if (!a || !p) return null;
                  const bend = curves?.[d.id];
                  if (Math.hypot(a.x - p.x, a.y - p.y) < 0.05) return null;
                  const path = bend
                    ? (() => {
                        const [c1, c2] = curveControls(a, p, bend);
                        return `M${fx(a.x)} ${fy(a.y)} C${fx(c1.x)} ${fy(c1.y)} ${fx(c2.x)} ${fy(c2.y)} ${fx(p.x)} ${fy(p.y)}`;
                      })()
                    : `M${fx(a.x)} ${fy(a.y)} L${fx(p.x)} ${fy(p.y)}`;
                  return (
                    <G key={`g${d.id}`}>
                      <Path d={path} stroke={d.color} strokeWidth={0.04} strokeDasharray="0.1 0.12" fill="none" opacity={0.6} />
                      <Circle cx={fx(a.x)} cy={fy(a.y)} r={r * 0.8} fill={d.color} opacity={0.22} />
                    </G>
                  );
                })
              : null}
            {dancers.map((d) => {
              const p = positions[d.id];
              if (!p) return null;
              const on = selected.has(d.id);
              return (
                <G key={d.id}>
                  {on ? <Circle cx={fx(p.x)} cy={fy(p.y)} r={r + 0.1} fill="none" stroke={colors.text} strokeWidth={0.06} /> : null}
                  <Circle cx={fx(p.x)} cy={fy(p.y)} r={r} fill={d.color} />
                  <SvgText x={fx(p.x)} y={fy(p.y) + r + labelSize} fontSize={labelSize} fill={colors.text} textAnchor="middle">
                    {d.name}
                  </SvgText>
                </G>
              );
            })}
          </G>
        </Svg>
      ) : null}
    </View>
  );
}

function MarkGlyph({ shape, color }: { shape: string; color: string }) {
  const s = 0.25;
  const w = 0.05;
  switch (shape) {
    case "x":
      return (
        <G>
          <Line x1={-s} y1={-s} x2={s} y2={s} stroke={color} strokeWidth={w} />
          <Line x1={-s} y1={s} x2={s} y2={-s} stroke={color} strokeWidth={w} />
        </G>
      );
    case "plus":
      return (
        <G>
          <Line x1={-s} y1={0} x2={s} y2={0} stroke={color} strokeWidth={w} />
          <Line x1={0} y1={-s} x2={0} y2={s} stroke={color} strokeWidth={w} />
        </G>
      );
    case "line":
      return <Line x1={-s * 1.6} y1={0} x2={s * 1.6} y2={0} stroke={color} strokeWidth={w} />;
    case "dot":
      return <Circle r={0.08} fill={color} />;
    case "t":
      return (
        <G>
          <Line x1={-s} y1={0} x2={s} y2={0} stroke={color} strokeWidth={w} />
          <Line x1={0} y1={0} x2={0} y2={s} stroke={color} strokeWidth={w} />
        </G>
      );
    default:
      // 사물(큐브 · 계단 · 단상 · 기둥)은 바닥 자리만 네모로
      return <Rect x={-0.3} y={-0.3} width={0.6} height={0.6} fill="none" stroke={color} strokeWidth={0.04} strokeDasharray="0.08 0.06" />;
  }
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
});
