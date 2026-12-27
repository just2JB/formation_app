import { memo, useEffect, useMemo, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
import Svg, { G, Line, Path, Polygon, Rect } from "react-native-svg";
import { leap, springTrack } from "@/lib/motion/spring";
import { colors } from "@/lib/theme";
import type { Preview } from "@/model/choreoShelf";
import { DANCER_COLORS, DANCER_RADIUS, gridXs, gridYs, stageShape } from "@/model/formationModel";
import type { StageSpec, XY } from "@/model/types";
import { dotLook } from "../stage/DancerLayer";
import { PAD } from "../stage/geometry";
import { outlinePoints } from "../stage/StageBackground";
import type { StageShapeResult } from "../stage/types";
import { spread } from "./spread";

const useNativeDriver = Platform.OS !== "web";

/** 화면이 나온 뒤에(useShown) 더 서 있는 초 · 멀리 갈 사람이 먼저 떠나고 가까이 설 사람은 이만큼 늦게 떠난다 · 모두 멈출 때까지 */
const STAND_SEC = 0.11;
const LATE_SEC = 0.08;
const GATHER_SEC = 0.91;
/** 모이기 시작해서 눈에는 다 선 것으로 보일 때까지 (ms). 편집기가 먼저 떠도 이때까지는 보인다 */
export const GATHER_MS = 590;

/** 바닥이 사람들과 함께 제자리로 줄어드는 표 */
const SHRINK_AT = STAND_SEC + LATE_SEC / 2;
const SHRINK = springTrack({ hz: 2.2, over: 0.012 }, SHRINK_AT, GATHER_SEC);
/** 줄어들기 직전에, 크게 그린 바닥을 걷어서 그 아래의 제 크기로 그린 바닥을 드러내는 초. 한 장으로 하면 기다리는 동안이나 다 선 뒤에 선이 흐리다 */
const SWAP_SEC = 0.07;
/** 처음에 무대가 화면보다 큰 만큼: 테두리가 화면 밖에 있다 */
const FILL = 1.04;

/** 온 화면에 서 있을 때 점의 지름: 한 사람이 쓰는 칸의 비율 · 가장 클 때 (px) */
const BIG = 0.34;
const BIGGEST = 52;
const POP_MS = 220;

/** 서버의 답을 기다리는 동안: 왼쪽 위부터 차례로 뛰었다 앉는다 */
const WAVE_AFTER_MS = 260;
const WAVE_SEC = 1.6;
const HOP_PART = 0.4;
const HOP = {
  when: [0, 0.2, 0.4, 0.58, 0.72, 0.86, 1],
  up: [0, 0.72, 1, 0.66, 0, 0, 0],
  tall: [1, 1.16, 1, 1.14, 0.8, 1.06, 1],
};
/** 뛰는 높이 (점의 지름이 1) · 모이기 시작할 때 뛰던 사람이 내려앉는 ms */
const HOP_HIGH = 0.85;
const LAND_MS = 110;

/** 누가 어디 서는지 모르는 동안 대신 서는 다섯 */
const STAND_INS = DANCER_COLORS.slice(0, 5).map((color, x) => ({ x, y: 0, color }));
const BLANK: StageSpec = { width: 10, depth: 8 };

type Box = { x: number; y: number; w: number; h: number };
/** 무대를 놓은 모습: 1m 의 px 과 본무대 한가운데 */
type Place = { unit: number; x: number; y: number };
type Person = { from: XY; to: XY; unit: number; big: number; color: string };

type Props = {
  /** 무대와 첫 대형. 아직 모르면 null */
  preview: Preview | null;
  w: number;
  h: number;
  /** 사람들이 흩어져 서는 곳 · 편집기의 무대가 놓일 칸 */
  open: Box;
  slot: Box;
  waiting: boolean;
  shown: boolean;
  /** 동작 줄이기: 처음부터 제자리에 서 있다 */
  still: boolean;
};

/**
 * 온 화면이 무대인 것처럼 크게 흩어져 있던 사람들이 첫 대형으로 모인다. 바닥도 함께 줄어들어 편집기의 무대와 같은 자리에 같은 크기로 선다.
 * 서버의 답을 기다리는 동안에는 모이지 않고 온 화면에서 차례로 뛴다.
 * 시계를 네이티브가 돌리므로, 아래에서 편집기를 그리느라 바쁜 동안에도 움직임이 끊기지 않는다.
 */
export const Gathering = memo(function Gathering({ preview, w, h, open, slot, waiting, shown, still }: Props) {
  const stage = useMemo<StageSpec>(() => (preview ? { width: preview.w, depth: preview.h, ...preview.extra } : BLANK), [preview]);
  const far = useMemo<Place>(() => ({ unit: Math.max(w / stage.width, h / stage.depth) * FILL, x: w / 2, y: h / 2 }), [stage, w, h]);
  const near = useMemo(() => placeIn(stage, slot), [stage, slot]);

  const crowd = preview?.dots.length ? preview.dots : null;
  // 바로 열리면 대신 설 사람이 필요 없다
  const [standIns] = useState(waiting && !crowd);
  const [seats] = useState(crowd ? crowd.length : STAND_INS.length);
  const people = useMemo<Person[]>(() => {
    const inside = ({ x, y }: XY) => ({ x: open.x + x, y: open.y + y });
    if (crowd) {
      const { at, room } = spread(crowd, open.w, open.h, seats);
      const big = Math.max(1, Math.min(room * BIG, BIGGEST) / (DANCER_RADIUS * 2 * near.unit));
      return crowd.map(({ x, y, c }, i) => ({
        from: inside(at[i]),
        to: { x: near.x + (x - stage.width / 2) * near.unit, y: near.y + (y - stage.depth / 2) * near.unit },
        unit: near.unit,
        big,
        color: c || colors.text,
      }));
    }
    if (!standIns) return [];
    const { at, room } = spread(STAND_INS, open.w, open.h);
    const unit = Math.min(room * BIG, BIGGEST) / (DANCER_RADIUS * 2);
    // 사람이 없는 대형이면 이 대형의 사람으로 보이지 않게 흐리게
    return STAND_INS.map(({ color }, i) => ({ from: inside(at[i]), to: inside(at[i]), unit, big: 1, color: preview ? colors.textMuted : color }));
  }, [crowd, near, open, preview, seats, stage, standIns]);

  /** 나타나는 시계 · 모이는 시계 · 파도타기 시계 (0 → 1) · 파도의 높이 */
  const [popping] = useState(() => new Animated.Value(still ? 1 : 0));
  const [gathering] = useState(() => new Animated.Value(still ? 1 : 0));
  const [waving] = useState(() => new Animated.Value(0));
  const [height] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (still) {
      popping.setValue(1);
      gathering.setValue(1);
      return undefined;
    }
    const pop = Animated.timing(popping, { toValue: 1, duration: POP_MS, easing: Easing.out(Easing.back(1.7)), useNativeDriver });
    pop.start();
    return () => pop.stop();
  }, [gathering, popping, still]);

  const alone = !crowd;
  useEffect(() => {
    if (still || !shown) return undefined;
    const tick = { toValue: 1, easing: Easing.linear, useNativeDriver };
    const run = waiting
      ? Animated.sequence([Animated.delay(WAVE_AFTER_MS), Animated.loop(Animated.timing(waving, { ...tick, duration: WAVE_SEC * 1000 }))])
      : Animated.parallel([
          Animated.timing(gathering, { ...tick, duration: GATHER_SEC * 1000 }),
          Animated.timing(height, { toValue: 0, duration: LAND_MS, useNativeDriver }),
          // 대신 서 있던 사람은 갈 곳이 없다
          ...(alone ? [Animated.timing(popping, { toValue: 0, duration: LAND_MS, useNativeDriver })] : []),
        ]);
    run.start();
    return () => run.stop();
  }, [alone, gathering, height, popping, shown, still, waiting, waving]);

  const farthest = Math.max(1, ...people.map(({ from, to }) => Math.hypot(to.x - from.x, to.y - from.y)));
  return (
    <>
      <Shrinking stage={stage} known={preview != null} w={w} h={h} slot={slot} far={far} near={near} gathering={gathering} />
      <View style={styles.corner}>
        {people.map(({ from, to, ...look }, i) => (
          <Dot
            key={i}
            {...look}
            fx={from.x}
            fy={from.y}
            tx={to.x}
            ty={to.y}
            late={LATE_SEC * (1 - Math.hypot(to.x - from.x, to.y - from.y) / farthest)}
            turn={((from.x - open.x) / open.w + (from.y - open.y) / open.h) / 2}
            popping={popping}
            gathering={gathering}
            waving={waving}
            height={height}
          />
        ))}
      </View>
    </>
  );
});

/** 편집기의 무대와 같은 자리 */
function placeIn(stage: StageSpec, slot: Box): Place {
  const { x0, y0, x1, y1 } = stageShape(stage).bounds;
  const unit = Math.min(slot.w / (x1 - x0 + PAD * 2), slot.h / (y1 - y0 + PAD * 2));
  return {
    unit,
    x: slot.x + slot.w / 2 + ((stage.width - x0 - x1) / 2) * unit,
    y: slot.y + slot.h / 2 + ((stage.depth - y0 - y1) / 2) * unit,
  };
}

type ShrinkingProps = {
  stage: StageSpec;
  /** 어떤 무대인지 아는지. 모르면 제자리도 없다 */
  known: boolean;
  w: number;
  h: number;
  slot: Box;
  far: Place;
  near: Place;
  gathering: Animated.Value;
};

/** 화면을 꽉 채운 바닥(far)이 제자리(near)로 줄어든다. 두 장이 늘 똑같이 겹쳐 있어서 위의 것을 걷어도 티가 나지 않는다 */
const Shrinking = memo(function Shrinking({ stage, known, w, h, slot, far, near, gathering }: ShrinkingProps) {
  const [big, small] = useMemo(() => {
    const follow = (inputRange: number[], outputRange: number[]) => gathering.interpolate({ inputRange, outputRange, extrapolate: "clamp" });
    const swap = [0, (SHRINK_AT - SWAP_SEC) / GATHER_SEC, SHRINK_AT / GATHER_SEC, 1];
    /** unit 크기로 그린 한 장의 움직임. off: 그 장의 한가운데에서 무대 가운데까지 · (cx, cy): 그 장의 한가운데 */
    const move = (unit: number, cx: number, cy: number, off: XY) => {
      const scale = SHRINK.at.map((p) => (far.unit + (near.unit - far.unit) * p) / unit);
      return [
        { translateX: follow(SHRINK.inputRange, SHRINK.at.map((p, i) => far.x + (near.x - far.x) * p - cx - off.x * scale[i])) },
        { translateY: follow(SHRINK.inputRange, SHRINK.at.map((p, i) => far.y + (near.y - far.y) * p - cy - off.y * scale[i])) },
        { scale: follow(SHRINK.inputRange, scale) },
      ];
    };
    const cx = slot.x + slot.w / 2;
    const cy = slot.y + slot.h / 2;
    return [
      { opacity: follow(swap, [1, 1, 0, 0]), transform: move(far.unit, w / 2, h / 2, { x: 0, y: 0 }) },
      { transform: move(near.unit, cx, cy, { x: near.x - cx, y: near.y - cy }) },
    ];
  }, [far, near, gathering, slot, w, h]);
  return (
    <>
      {known ? (
        <Animated.View style={[styles.slot, { left: slot.x, top: slot.y, width: slot.w, height: slot.h }, small]}>
          <Floor stage={stage} w={slot.w} h={slot.h} unit={near.unit} x={near.x - slot.x} y={near.y - slot.y} line={1} />
        </Animated.View>
      ) : null}
      <Animated.View style={[StyleSheet.absoluteFill, big]}>
        <Floor stage={stage} w={w} h={h} unit={far.unit} x={far.x} y={far.y} line={far.unit / near.unit} />
      </Animated.View>
    </>
  );
});

type FloorProps = Place & {
  stage: StageSpec;
  w: number;
  h: number;
  /** 격자의 굵기 (px). 가까이에서 볼수록 굵어야 줄어드는 동안 굵기가 갑자기 바뀌지 않는다 */
  line: number;
};

/** 바닥과 격자. 글자와 거리 눈금은 편집기가 뜰 때 함께 나타난다 */
const Floor = memo(function Floor({ stage, w, h, unit, x, y, line }: FloorProps) {
  const shape = stageShape(stage) as StageShapeResult;
  const { bounds: b, floor } = shape;
  const middle = stage.width / 2;
  const grid = [
    ...(gridXs(stage, b.x0, b.x1) as number[]).filter((at) => Math.abs(at - middle) > 1e-6).map((at) => `M${at} ${b.y0}V${b.y1}`),
    ...(gridYs(stage, b.y0, b.y1) as number[]).map((at) => `M${b.x0} ${at}H${b.x1}`),
  ].join("");
  return (
    <Svg width={w} height={h}>
      <G transform={`translate(${x - middle * unit} ${y - (stage.depth / 2) * unit}) scale(${unit})`}>
        {floor ? <Rect x={floor.x0} y={floor.y0} width={floor.x1 - floor.x0} height={floor.y1 - floor.y0} fill={colors.floor} /> : null}
        <Polygon points={outlinePoints(shape, same, same)} fill={colors.stage} stroke={colors.stageOutline} strokeWidth={0.03} />
        <Path d={grid} fill="none" stroke={colors.stageGrid} strokeWidth={line} vectorEffect="non-scaling-stroke" />
        <Line
          x1={middle}
          y1={0}
          x2={middle}
          y2={stage.depth}
          stroke={colors.stageCenter}
          strokeWidth={line}
          strokeDasharray={[5 * line, 4 * line]}
          vectorEffect="non-scaling-stroke"
        />
      </G>
    </Svg>
  );
});

const same = (v: number) => v;

type DotProps = Omit<Person, "from" | "to"> & {
  fx: number;
  fy: number;
  tx: number;
  ty: number;
  late: number;
  /** 왼쪽 위 0 → 오른쪽 아래 1: 파도타기 차례 */
  turn: number;
  popping: Animated.Value;
  gathering: Animated.Value;
  waving: Animated.Value;
  height: Animated.Value;
};

/** 한 사람. unit: 다 모였을 때 1m 의 px · big: 온 화면에 서 있을 때 그보다 큰 만큼 */
const Dot = memo(function Dot({ fx, fy, tx, ty, unit, big, color, late, turn, popping, gathering, waving, height }: DotProps) {
  const look = useMemo(() => dotLook(unit), [unit]);
  const move = useMemo(() => {
    const [dx, dy] = [tx - fx, ty - fy];
    const size = DANCER_RADIUS * 2 * unit;
    const { inputRange, at, along, across } = leap(Math.hypot(dx, dy) / size, STAND_SEC + late, GATHER_SEC);
    const follow = (outputRange: number[]) => gathering.interpolate({ inputRange, outputRange, extrapolate: "clamp" });
    // 가면서 제 크기로 작아진다
    const grown = at.map((p) => 1 + (big - 1) * (1 - Math.min(1, p)));
    const angle = Math.atan2(dy, dx);

    const start = (1 - HOP_PART) * turn;
    const beats = [0, ...HOP.when.map((t) => start + HOP_PART * t), 1];
    const hop = (values: number[]) =>
      Animated.multiply(height, waving.interpolate({ inputRange: beats, outputRange: [0, ...values, 0], extrapolate: "clamp" }));
    return {
      opacity: popping.interpolate({ inputRange: [0, 0.5], outputRange: [0, 1], extrapolate: "clamp" }),
      transform: [
        { translateX: follow(at.map((p) => fx + dx * p)) },
        { translateY: follow(at.map((p) => fy + dy * p)) },
        { translateY: hop(HOP.up.map((v) => -v * HOP_HIGH * size * big)) },
        // 가는 쪽으로 돌려서 늘리고 되돌린다
        { rotate: `${angle}rad` },
        { scaleX: follow(along.map((v, i) => v * grown[i])) },
        { scaleY: follow(across.map((v, i) => v * grown[i])) },
        { rotate: `${-angle}rad` },
        { scaleX: Animated.add(popping, hop(HOP.tall.map((v) => 1 / v - 1))) },
        { scaleY: Animated.add(popping, hop(HOP.tall.map((v) => v - 1))) },
      ],
    };
  }, [fx, fy, tx, ty, unit, big, late, turn, popping, gathering, waving, height]);
  return (
    <Animated.View style={[styles.dot, look.dot, { backgroundColor: color }, move]}>
      <View style={[styles.shine, look.shine]} />
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  slot: { position: "absolute" },
  corner: { position: "absolute", left: 0, top: 0, width: 0, height: 0 },
  dot: { position: "absolute", borderColor: "rgba(0,0,0,0.28)" },
  shine: { position: "absolute" },
});
