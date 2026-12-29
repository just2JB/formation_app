import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Animated, PixelRatio, Platform, StyleSheet, Text, View } from "react-native";
import { addSpot, measureNode, ROOT, type Rect } from "@/features/helper/spots";
import { colors } from "@/lib/theme";
import { DANCER_RADIUS } from "@/model/formationModel";
import { PEOPLE_SPOTS } from "@/model/helperTopics";
import type { StageFrames } from "@/model/stageFrames";
import type { Dancer, XY } from "@/model/types";
import { numberInk, viewDirOf } from "./geometry";
import type { CoordFn } from "./types";
import { useFrameValue } from "./useStageFrame";

/** 자리가 없는 사람을 치워 두는 곳 (px) */
const AWAY: XY = { x: -99999, y: -99999 };
/** 확대가 멎고 이만큼 지나면 점을 그 크기로 다시 그린다. 그동안은 통째로 늘려 보인다 */
const SETTLE_MS = 160;
/** 이름 칸의 폭 (m) */
const NAME_W = 6;

type Mover = { x: Animated.Value; y: Animated.Value; at: XY };
type Aim = { frames: StageFrames; toPx: (p: XY) => XY };

const value = (v: number) => new Animated.Value(v, { useNativeDriver: Platform.OS !== "web" });

/**
 * 점들의 화면 자리. 네이티브 뷰를 직접 옮기는 값이라, 재생 중 프레임마다 자리가 바뀌어도 화면을 다시 그리지 않는다.
 */
function createMovers() {
  const movers = new Map<string, Mover>();
  let aim: Aim | null = null;
  const spot = (id: string) => {
    const p = aim?.frames.get().positions[id];
    return p && aim ? aim.toPx(p) : AWAY;
  };
  return {
    /** 어느 무대를 어떻게 화면에 놓을지. 새로 생기는 점이 처음부터 제자리에 나타나게 그리는 동안 정해 둔다 */
    aim(next: Aim) {
      aim = next;
    },
    of(id: string) {
      let mover = movers.get(id);
      if (!mover) {
        const at = spot(id);
        mover = { x: value(at.x), y: value(at.y), at };
        movers.set(id, mover);
      }
      return mover;
    },
    /** 바뀐 점만 지금 자리로 */
    place() {
      movers.forEach((mover, id) => {
        const { x, y } = spot(id);
        if (x !== mover.at.x) mover.x.setValue(x);
        if (y !== mover.at.y) mover.y.setValue(y);
        mover.at = { x, y };
      });
    },
  };
}
type Movers = ReturnType<typeof createMovers>;

type Props = {
  dancers: Dancer[];
  frames: StageFrames;
  selected: Set<string>;
  fx: CoordFn;
  fy: CoordFn;
  flipX: boolean;
  flipped: boolean;
  markMode: boolean;
  /** 눌러서 고를 수 있다 */
  pickable: boolean;
  /** 확대하지 않았을 때 1m 의 화면 px */
  baseScale: number;
  zoom: number;
  /** 무대 그림 왼쪽 위의 화면 자리와, 그 자리의 무대 좌표 */
  offX: number;
  offY: number;
  left: number;
  top: number;
  width: number;
  height: number;
};

/** 댄서 점 · 번호 · 이름. 자리는 frames 를 직접 구독해 옮기고, 여기서는 생김새가 바뀔 때만 다시 그린다 */
export const DancerLayer = memo(function DancerLayer({
  dancers,
  frames,
  selected,
  fx,
  fy,
  flipX,
  flipped,
  markMode,
  pickable,
  baseScale,
  zoom,
  offX,
  offY,
  left,
  top,
  width,
  height,
}: Props) {
  const [movers] = useState(createMovers);
  const toPx = useCallback(
    (p: XY) => ({
      x: PixelRatio.roundToNearestPixel((fx(p.x) - left) * baseScale),
      y: PixelRatio.roundToNearestPixel((fy(p.y) - top) * baseScale),
    }),
    [baseScale, fx, fy, left, top],
  );
  movers.aim({ frames, toPx });
  useLayoutEffect(() => {
    movers.place();
    return frames.subscribe(movers.place);
  }, [frames, movers, toPx]);

  // 연습에서 젤리가 끌 사람을 감싼다: 점은 네이티브가 옮겨서 잴 수 없으므로 자리를 계산해 준다
  const layerRef = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => {
    const r = (DANCER_RADIUS + 0.01) * baseScale * zoom;
    const spotted = (["dancer-0", "dancer-on"] as const).map((name, i) => {
      // 두 번째는 고른 사람 가운데 한 명
      const dancer = i === 0 ? dancers[0] : dancers.find(({ id }) => selected.has(id));
      if (!dancer) return () => {};
      return addSpot(name, {
        layer: ROOT,
        deck: "down",
        measure: (tell) =>
          measureNode(layerRef.current, (rect: Rect | null) => {
            const { at } = movers.of(dancer.id);
            tell(rect && { x: rect.x + at.x * zoom - r, y: rect.y + at.y * zoom - r, w: r * 2, h: r * 2 });
          }),
      });
    });
    return () => spotted.forEach((leave) => leave());
  }, [baseScale, dancers, movers, selected, zoom]);
  // 사람을 골라야 나오는 버튼을 알려 줄 때: 무대에 보이는 사람들을 한꺼번에 감싼다
  useEffect(() => {
    if (!pickable || dancers.length === 0) return undefined;
    const r = (DANCER_RADIUS + 0.12) * baseScale * zoom;
    const inStage = (tell: (stage: Rect | null, at: Rect | null) => void) =>
      measureNode(layerRef.current, (rect) => tell(rect && { x: rect.x - offX, y: rect.y - offY, w: width, h: height }, rect));
    const entry = {
      layer: ROOT,
      deck: "down" as const,
      room: (tell: (rect: Rect | null) => void) => inStage(tell),
      measure: (tell: (rect: Rect | null) => void) =>
        inStage((stage, rect) => {
          if (!stage || !rect) return tell(null);
          const spots = dancers.map(({ id }) => movers.of(id).at);
          const x0 = Math.max(stage.x, rect.x + Math.min(...spots.map(({ x }) => x)) * zoom - r);
          const x1 = Math.min(stage.x + stage.w, rect.x + Math.max(...spots.map(({ x }) => x)) * zoom + r);
          const y0 = Math.max(stage.y, rect.y + Math.min(...spots.map(({ y }) => y)) * zoom - r);
          const y1 = Math.min(stage.y + stage.h, rect.y + Math.max(...spots.map(({ y }) => y)) * zoom + r);
          // 확대해서 아무도 보이지 않으면 무대를 가리킨다
          tell(x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : stage);
        }),
    };
    const leaves = PEOPLE_SPOTS.map((name) => addSpot(name, entry));
    return () => leaves.forEach((leave) => leave());
  }, [baseScale, dancers, height, movers, offX, offY, pickable, width, zoom]);

  const [drawnZoom, setDrawnZoom] = useState(zoom);
  useEffect(() => {
    if (zoom === drawnZoom) return undefined;
    const t = setTimeout(() => setDrawnZoom(zoom), SETTLE_MS);
    return () => clearTimeout(t);
  }, [drawnZoom, zoom]);

  return (
    <View
      ref={layerRef}
      collapsable={false}
      style={[
        StyleSheet.absoluteFill,
        {
          opacity: markMode ? 0.4 : 1,
          // 늘리기는 칸 가운데가 기준이라 왼쪽 위가 제자리에 오게 그만큼 민다
          transform: [
            { translateX: offX + ((zoom - 1) * width) / 2 },
            { translateY: offY + ((zoom - 1) * height) / 2 },
            { scale: zoom },
          ],
        },
      ]}
    >
      {dancers.map((d, i) => {
        const on = selected.has(d.id);
        return (
          <DancerDot
            key={d.id}
            id={d.id}
            movers={movers}
            num={i + 1}
            name={d.name}
            color={d.color}
            unit={baseScale * drawnZoom}
            shrink={1 / drawnZoom}
            // 고른 사람만 방향 · 높이를 보인다
            frames={on ? frames : null}
            flipX={flipX}
            flipped={flipped}
          />
        );
      })}
    </View>
  );
});

type DotProps = {
  id: string;
  movers: Movers;
  num: number;
  name: string;
  color: string;
  /** 1m 를 그릴 크기 (px) · 확대한 만큼 되줄이는 비율 */
  unit: number;
  shrink: number;
  frames: StageFrames | null;
  flipX: boolean;
  flipped: boolean;
};

const DancerDot = memo(function DancerDot({ id, movers, num, name, color, unit, shrink, frames, flipX, flipped }: DotProps) {
  const [move] = useState(() => {
    const { x, y } = movers.of(id);
    return [styles.spot, { transform: [{ translateX: x }, { translateY: y }] }];
  });
  const look = useMemo(() => dotLook(unit), [unit]);
  return (
    <Animated.View style={move}>
      <View style={[styles.dot, look.dot, { backgroundColor: color, transform: [{ scale: shrink }] }]}>
        {frames ? <View style={[styles.free, look.ring]} /> : null}
        <View style={[styles.free, look.shine]} />
        <Text allowFontScaling={false} style={[styles.num, num >= 10 ? look.numSmall : look.num, { color: numberInk(color) }]}>
          {num}
        </Text>
        <Text allowFontScaling={false} numberOfLines={1} style={[styles.name, look.name]}>
          {name}
        </Text>
        {frames ? <DotPose id={id} frames={frames} unit={unit} look={look} flipX={flipX} flipped={flipped} /> : null}
      </View>
    </Animated.View>
  );
});

/** 고른 사람의 방향 화살표 · 4단 높이 */
function DotPose({
  id,
  frames,
  unit,
  look,
  flipX,
  flipped,
}: {
  id: string;
  frames: StageFrames;
  unit: number;
  look: ReturnType<typeof dotLook>;
  flipX: boolean;
  flipped: boolean;
}) {
  const facing = useFrameValue(frames, (f) => Math.round(f.positions[id]?.facing ?? 0), 0);
  const level = useFrameValue(frames, (f) => Math.round(f.positions[id]?.level ?? 0), 0);
  const dir = viewDirOf(facing, flipX, flipped);
  return (
    <>
      <View style={[styles.free, styles.arrowTurn, look.arrowTurn, { transform: [{ rotate: `${Math.atan2(-dir.x, dir.y)}rad` }] }]}>
        <View style={[styles.arrow, look.arrow]} />
      </View>
      {[0, 1, 2, 3].map((k) => (
        <View
          key={k}
          style={[styles.free, look.level, { top: look.level.top + (k - 1.5) * 0.13 * unit }, k <= level ? styles.levelOn : styles.levelOff]}
        />
      ))}
    </>
  );
}

/** 점 생김새 (웹 .fmDancer 그대로: 무대 단위 m × unit) */
function dotLook(unit: number) {
  const r = DANCER_RADIUS;
  // 테두리 0.02 는 원의 가장자리를 가운데에 두고 그린다
  const half = (r + 0.01) * unit;
  /** 가운데가 점 가운데에 오는 바깥 반지름 out(m) 의 동그라미. 점의 테두리 안쪽이 기준이라 그만큼 뺀다 */
  const edge = 0.02 * unit;
  const disc = (out: number) => {
    const o = out * unit;
    return { left: half - edge - o, top: half - edge - o, width: o * 2, height: o * 2, borderRadius: o };
  };
  const nameH = 0.36 * unit;
  return {
    dot: { left: -half, top: -half, width: half * 2, height: half * 2, borderRadius: half, borderWidth: edge },
    ring: { ...disc(r + 0.085), borderWidth: 0.03 * unit, borderColor: colors.text },
    shine: { ...disc(r - 0.026), borderWidth: 0.018 * unit, borderColor: "rgba(255,255,255,0.35)" },
    num: { fontSize: 0.29 * unit, lineHeight: 0.4 * unit },
    numSmall: { fontSize: 0.24 * unit, lineHeight: 0.34 * unit },
    name: {
      left: half - edge - (NAME_W / 2) * unit,
      width: NAME_W * unit,
      // 웹은 한 줄 글자의 폭을 부모(점)의 폭으로 묶는다
      maxWidth: NAME_W * unit,
      // 글자 밑선이 가운데에서 r + 0.33 아래에 온다
      top: half - edge + (r + 0.24) * unit - nameH / 2,
      fontSize: 0.25 * unit,
      lineHeight: nameH,
    },
    arrowTurn: disc(r + 0.22),
    arrow: { borderLeftWidth: 0.1 * unit, borderRightWidth: 0.1 * unit, borderTopWidth: 0.16 * unit },
    level: {
      left: half - edge + (r + 0.3 - 0.055) * unit,
      top: half - edge - 0.055 * unit,
      width: 0.11 * unit,
      height: 0.11 * unit,
      borderRadius: 0.055 * unit,
      borderWidth: 0.02 * unit,
    },
  };
}

const styles = StyleSheet.create({
  spot: { position: "absolute", left: 0, top: 0, width: 1, height: 1 },
  free: { position: "absolute" },
  dot: { position: "absolute", alignItems: "center", justifyContent: "center", borderColor: "rgba(0,0,0,0.28)" },
  num: { fontWeight: "700", textAlign: "center", includeFontPadding: false, textAlignVertical: "center" },
  name: { position: "absolute", color: colors.text, textAlign: "center", includeFontPadding: false, textAlignVertical: "center" },
  arrowTurn: { alignItems: "center", justifyContent: "flex-end" },
  arrow: { width: 0, height: 0, borderLeftColor: "transparent", borderRightColor: "transparent", borderTopColor: "#fff" },
  levelOn: { borderColor: "#fff", backgroundColor: "#fff" },
  levelOff: { borderColor: "rgba(255,255,255,0.7)" },
});
