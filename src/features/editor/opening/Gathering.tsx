import { memo, useEffect, useMemo, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
import Svg, { G, Line, Path, Polygon, Rect } from "react-native-svg";
import { leap } from "@/lib/motion/spring";
import { colors } from "@/lib/theme";
import type { Preview } from "@/model/choreoShelf";
import { DANCER_COLORS, DANCER_RADIUS, gridXs, gridYs, stageShape } from "@/model/formationModel";
import type { StageSpec } from "@/model/types";
import { dotLook } from "../stage/DancerLayer";
import { PAD } from "../stage/geometry";
import { outlinePoints } from "../stage/StageBackground";
import type { StageShapeResult } from "../stage/types";

const useNativeDriver = Platform.OS !== "web";

/** 모여 있는 초 · 멀리 갈 사람이 먼저 떠나고 가까이 설 사람은 이만큼 늦게 떠난다 · 모두 멈출 때까지 */
const HUDDLE_SEC = 0.12;
const LATE_SEC = 0.09;
const LEAP_SEC = 0.95;
/** 눈에는 다 선 것으로 보일 때 (ms). 편집기가 먼저 떠도 이때까지는 보인다 */
export const GATHER_MS = 620;
/** 모였을 때 가운데에서 떨어진 만큼 (제자리까지 가는 길이의 비율) */
const HUDDLE = 0.14;

/** 다 서고도 기다리는 동안: 왼쪽부터 차례로 뛰었다 앉는다 */
const WAVE_SEC = 1.5;
const HOP_PART = 0.4;
const HOP = {
  when: [0, 0.2, 0.4, 0.58, 0.72, 0.86, 1],
  up: [0, 0.72, 1, 0.66, 0, 0, 0],
  tall: [1, 1.16, 1, 1.14, 0.8, 1.06, 1],
};
const HOP_HIGH = 0.45;
/** 걷힐 때 뛰던 사람이 제자리에 내려앉는 ms. 아래에 나타나는 편집기의 점과 겹쳐 둘로 보이지 않게 한다 */
const LAND_MS = 110;

/** 누가 어디 서는지 모를 때 대신 서는 다섯 (가운데에서 떨어진 만큼, m) */
const STAND_INS = [
  [-1.6, -0.6],
  [-0.8, 0],
  [0, 0.6],
  [0.8, 0],
  [1.6, -0.6],
].map(([dx, dy], i) => ({ dx, dy, color: DANCER_COLORS[i] }));
const BLANK: StageSpec = { width: 10, depth: 8 };

type Person = { dx: number; dy: number; color: string };
type Props = {
  preview: Preview | null;
  w: number;
  h: number;
  /** 동작 줄이기: 처음부터 제자리에 서 있다 */
  still: boolean;
  /** 걷히기 시작했는지 */
  leaving: boolean;
};

/** 편집기의 무대와 같은 자리에 같은 크기로 그린 바닥과, 가운데에서 첫 대형으로 뛰어가 서는 사람들 */
export const Gathering = memo(function Gathering({ preview, w, h, still, leaving }: Props) {
  const stage = useMemo<StageSpec>(() => (preview ? { width: preview.w, depth: preview.h, ...preview.extra } : BLANK), [preview]);
  const people = useMemo<Person[]>(() => {
    if (!preview) return STAND_INS;
    // 사람이 없는 대형: 이 대형의 사람으로 보이지 않게 흐리게
    if (preview.dots.length === 0) return STAND_INS.map((one) => ({ ...one, color: colors.textMuted }));
    return preview.dots.map(({ x, y, c }) => ({ dx: x - stage.width / 2, dy: y - stage.depth / 2, color: c || colors.text }));
  }, [preview, stage]);
  const { x0, y0, x1, y1 } = stageShape(stage).bounds;
  const viewW = x1 - x0 + PAD * 2;
  const viewH = y1 - y0 + PAD * 2;
  const unit = Math.min(w / viewW, h / viewH);
  const left = (w - viewW * unit) / 2 + (PAD - x0) * unit;
  const top = (h - viewH * unit) / 2 + (PAD - y0) * unit;

  /** 뛰어가는 시계 · 파도타기 시계 (0 → 1) · 파도의 높이 */
  const [leaping] = useState(() => new Animated.Value(still ? 1 : 0));
  const [waving] = useState(() => new Animated.Value(0));
  const [height] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (still) {
      leaping.setValue(1);
      return undefined;
    }
    const tick = { toValue: 1, easing: Easing.linear, useNativeDriver };
    const run = Animated.sequence([
      Animated.timing(leaping, { ...tick, duration: LEAP_SEC * 1000 }),
      Animated.loop(Animated.timing(waving, { ...tick, duration: WAVE_SEC * 1000 })),
    ]);
    run.start();
    return () => run.stop();
  }, [leaping, still, waving]);
  useEffect(() => {
    if (leaving) Animated.timing(height, { toValue: 0, duration: LAND_MS, useNativeDriver }).start();
  }, [height, leaving]);

  const farthest = Math.max(0.01, ...people.map(({ dx, dy }) => Math.hypot(dx, dy)));
  const first = Math.min(...people.map(({ dx }) => dx));
  const span = Math.max(0.01, Math.max(...people.map(({ dx }) => dx)) - first);
  return (
    <>
      {preview ? <Floor stage={stage} w={w} h={h} place={`translate(${left} ${top}) scale(${unit})`} /> : null}
      <View style={[styles.center, { left: left + (stage.width / 2) * unit, top: top + (stage.depth / 2) * unit }]}>
        {people.map((person, i) => (
          <Dot
            key={i}
            {...person}
            unit={unit}
            late={LATE_SEC * (1 - Math.hypot(person.dx, person.dy) / farthest)}
            turn={(person.dx - first) / span}
            leaping={leaping}
            waving={waving}
            height={height}
          />
        ))}
      </View>
    </>
  );
});

type FloorProps = { stage: StageSpec; w: number; h: number; place: string };

/** 바닥과 격자. 글자와 거리 눈금은 편집기가 뜰 때 함께 나타난다 */
const Floor = memo(function Floor({ stage, w, h, place }: FloorProps) {
  const shape = stageShape(stage) as StageShapeResult;
  const { bounds: b, floor } = shape;
  const middle = stage.width / 2;
  const grid = [
    ...(gridXs(stage, b.x0, b.x1) as number[]).filter((x) => Math.abs(x - middle) > 1e-6).map((x) => `M${x} ${b.y0}V${b.y1}`),
    ...(gridYs(stage, b.y0, b.y1) as number[]).map((y) => `M${b.x0} ${y}H${b.x1}`),
  ].join("");
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      <G transform={place}>
        {floor ? <Rect x={floor.x0} y={floor.y0} width={floor.x1 - floor.x0} height={floor.y1 - floor.y0} fill={colors.floor} /> : null}
        <Polygon points={outlinePoints(shape, same, same)} fill={colors.stage} stroke={colors.stageOutline} strokeWidth={0.03} />
        <Path d={grid} fill="none" stroke={colors.stageGrid} strokeWidth={1} vectorEffect="non-scaling-stroke" />
        <Line
          x1={middle}
          y1={0}
          x2={middle}
          y2={stage.depth}
          stroke={colors.stageCenter}
          strokeWidth={1}
          strokeDasharray="5 4"
          vectorEffect="non-scaling-stroke"
        />
      </G>
    </Svg>
  );
});

const same = (v: number) => v;

type DotProps = Person & {
  unit: number;
  late: number;
  /** 왼쪽 끝 0 → 오른쪽 끝 1: 파도타기 차례 */
  turn: number;
  leaping: Animated.Value;
  waving: Animated.Value;
  height: Animated.Value;
};

/** 한 사람. 시계를 네이티브가 돌리므로, 아래에서 편집기를 그리느라 바쁜 동안에도 움직임이 끊기지 않는다 */
const Dot = memo(function Dot({ dx, dy, color, unit, late, turn, leaping, waving, height }: DotProps) {
  const look = useMemo(() => dotLook(unit), [unit]);
  const transform = useMemo(() => {
    const far = (Math.hypot(dx, dy) * (1 - HUDDLE)) / (DANCER_RADIUS * 2);
    const { inputRange, at, along, across } = leap(far, HUDDLE_SEC + late, LEAP_SEC);
    const follow = (outputRange: number[]) => leaping.interpolate({ inputRange, outputRange, extrapolate: "clamp" });
    const path = (d: number) => follow(at.map((p) => d * unit * (HUDDLE + (1 - HUDDLE) * p)));
    const angle = Math.atan2(dy, dx);

    const start = (1 - HOP_PART) * turn;
    const beats = [0, ...HOP.when.map((t) => start + HOP_PART * t), 1];
    const hop = (values: number[]) =>
      waving.interpolate({ inputRange: beats, outputRange: [values[0], ...values, values[0]], extrapolate: "clamp" });
    return [
      { translateX: path(dx) },
      { translateY: path(dy) },
      { translateY: Animated.multiply(height, hop(HOP.up.map((v) => -v * HOP_HIGH * unit))) },
      // 가는 쪽으로 돌려서 늘리고 되돌린다
      { rotate: `${angle}rad` },
      { scaleX: follow(along) },
      { scaleY: follow(across) },
      { rotate: `${-angle}rad` },
      { scaleX: hop(HOP.tall.map((v) => 1 / v)) },
      { scaleY: hop(HOP.tall) },
    ];
  }, [dx, dy, unit, late, turn, leaping, waving, height]);
  return (
    <Animated.View style={[styles.dot, look.dot, { backgroundColor: color, transform }]}>
      <View style={[styles.shine, look.shine]} />
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  center: { position: "absolute", width: 0, height: 0 },
  dot: { position: "absolute", borderColor: "rgba(0,0,0,0.28)" },
  shine: { position: "absolute" },
});
