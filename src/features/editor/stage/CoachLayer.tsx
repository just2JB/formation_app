import { memo, useEffect, useMemo, useRef, type ComponentRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { useAnimatedStyle } from "react-native-reanimated";
import Svg, { Circle, G, Line, Polygon, Rect } from "react-native-svg";
import { Hand, useHandClock } from "@/features/helper/Hand";
import { setGrip, useHelper, type Coach } from "@/features/helper/helper";
import { addSpot, measureNode, ROOT, type Spot } from "@/features/helper/spots";
import { colors, radius } from "@/lib/theme";
import { FRAME_MS, MOVE_MS, frameHand, moveHand, planFrame, reached } from "@/model/coach";
import { DANCER_RADIUS } from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { StageFrames } from "@/model/stageFrames";
import type { Dancer, StageSpec, XY } from "@/model/types";
import { arrowHead } from "./geometry";
import { useFrameValue } from "./useStageFrame";

/** 여러 명을 골라야 하는 버튼을 안내할 때도 감싸는 손을 보인다 */
const FRAME: Coach = { kind: "frame" };
/** 움직임 줄이기에서 멈춰 보일 때: 손가락이 누르고 있는 모습 */
const STILL_MS = 700;

type Place = {
  /** 저장 좌표를 무대 칸의 px 로 · 1m 의 px */
  toPx: (p: XY) => XY;
  unit: number;
  width: number;
  height: number;
};
type Props = Place & {
  stage: StageSpec;
  dancers: Dancer[];
  frames: StageFrames;
  /** 꾹 눌러 영역 고르기가 준비됐거나 끌고 있다 */
  gripped: boolean;
};

/** 무대 위에서 손을 그려 어디를 눌러 어디까지 끄는지 보인다 (연습 · 여러 명 고르기 안내) */
export const CoachLayer = memo(function CoachLayer({ stage, dancers, frames, gripped, ...place }: Props) {
  const coach = useHelper((now) => now.coach ?? (now.aim?.spot === "crowd" ? FRAME : null));
  useEffect(() => {
    if (!coach) return undefined;
    setGrip(gripped);
    return () => setGrip(false);
  }, [coach, gripped]);
  if (!coach) return null;
  return (
    <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      {coach.kind === "move" ? <Move {...place} coach={coach} dancers={dancers} frames={frames} /> : <Frame {...place} coach={coach} stage={stage} frames={frames} gripped={gripped} />}
    </View>
  );
});

/** 도우미가 감쌀 자리 (무대 칸의 px) */
function useCoachSpot(name: Spot, at: XY, r: number) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const { x, y } = at;
  useEffect(
    () =>
      addSpot(name, {
        layer: ROOT,
        deck: "down",
        measure: (tell) => measureNode(ref.current, (box) => tell(box && { x: box.x + x - r, y: box.y + y - r, w: r * 2, h: r * 2 })),
      }),
    [name, x, y, r],
  );
  return ref;
}

/* ───────── 점선 자리까지 옮기기 ───────── */

/** 고리 위에 선 캐릭터의 키 */
const JELLY = 36;
const TAG_H = 24;

function Move({ coach, dancers, frames, toPx, unit, width, height }: Place & { coach: Extract<Coach, { kind: "move" }>; dancers: Dancer[]; frames: StageFrames }) {
  const { from, to, held } = coach;
  const r = Math.max(12, (DANCER_RADIUS + 0.1) * unit);
  const people = useMemo(
    () =>
      dancers
        .filter(({ id }) => to[id] && from[id])
        .map(({ id, color }) => ({ id, color, a: toPx(from[id]), b: toPx(to[id]) })),
    [dancers, from, to, toPx],
  );
  const near = useFrameValue(held ? frames : null, (frame) => reached(frame.positions, to), false);
  const lead = people[0];
  /** 화면에서 위로 가는지. 말은 가는 쪽의 너머에 적는다 */
  const up = lead != null && lead.b.y < lead.a.y;
  // 끄는 동안에는 그 자리에 도우미가 서 있다
  const off = r + 6 + (held ? JELLY : 0);
  const ref = useCoachSpot("coach-to", lead?.b ?? { x: 0, y: 0 }, r);
  if (!lead) return null;
  return (
    <>
      <View ref={ref} collapsable={false} style={StyleSheet.absoluteFill} />
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        {people.map(({ id, color, a, b }) => {
          const line = between(a, b, DANCER_RADIUS * unit + 3, r + 3);
          return (
            <G key={id}>
              {held || !line ? null : (
                <>
                  <Line {...line} stroke={colors.text} strokeOpacity={0.75} strokeWidth={2} strokeDasharray="2 5" strokeLinecap="round" />
                  <Polygon points={arrowHead(line, 9)} fill={colors.text} />
                </>
              )}
              <Circle cx={b.x} cy={b.y} r={r} fill={color} fillOpacity={near ? 0.45 : 0.14} stroke={near ? colors.text : color} strokeWidth={2} strokeDasharray={near ? undefined : "5 4"} />
            </G>
          );
        })}
      </Svg>
      {held && !near ? null : <Tag at={{ x: lead.b.x, y: lead.b.y + (up ? -off - TAG_H : off) }} text={held ? t("손 떼기") : t("여기까지")} width={width} height={height} />}
      {held ? null : <Drag people={people} unit={unit} />}
    </>
  );
}

type Person = { id: string; color: string; a: XY; b: XY };
/** 손이 한 명을 끌면 흐린 사람들이 함께 따라간다 */
function Drag({ people, unit }: { people: Person[]; unit: number }) {
  const ms = useHandClock(MOVE_MS, STILL_MS);
  const [{ a, b }] = people;
  const r = DANCER_RADIUS * unit;
  const by = { x: b.x - a.x, y: b.y - a.y };
  const ghosts = useAnimatedStyle(() => {
    const [seen, , gone] = moveHand(ms.get());
    return { opacity: gone > 0 ? seen * 0.6 : 0, transform: [{ translateX: by.x * gone }, { translateY: by.y * gone }] };
  });
  return (
    <>
      <Animated.View style={[StyleSheet.absoluteFill, ghosts]}>
        {people.map(({ id, color, a: spot }) => (
          <View key={id} style={[styles.ghost, { left: spot.x - r, top: spot.y - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: color }]} />
        ))}
      </Animated.View>
      <Hand ms={ms} moves={moveHand} from={a} to={b} />
    </>
  );
}

/** 두 자리 사이의 줄. 양 끝을 그만큼 뺀다 */
function between(a: XY, b: XY, near: number, far: number) {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  if (length < near + far + 6) return null;
  const ux = (b.x - a.x) / length;
  const uy = (b.y - a.y) / length;
  return { x1: a.x + ux * near, y1: a.y + uy * near, x2: b.x - ux * far, y2: b.y - uy * far };
}

/* ───────── 빈 곳에서 끌어 감싸기 ───────── */

/** 누를 자리를 감싸는 크기 */
const CORNER = 13;

/** coach: 다시 가리킬 때마다 새것이라, 그때의 자리로 다시 잰다 */
function Frame({ coach, stage, frames, gripped, toPx, width, height }: Place & { coach: Coach; stage: StageSpec; frames: StageFrames; gripped: boolean }) {
  const box = useMemo(() => coach && planFrame(frames.get().positions, stage), [coach, frames, stage]);
  const a = useMemo(() => (box ? toPx(box.a) : { x: 0, y: 0 }), [box, toPx]);
  const b = useMemo(() => (box ? toPx(box.b) : { x: 0, y: 0 }), [box, toPx]);
  const start = useCoachSpot("coach-from", a, CORNER);
  const end = useCoachSpot("coach-to", b, CORNER);
  if (!box) return null;
  /** 상자 안쪽 */
  const sx = b.x < a.x ? -1 : 1;
  const sy = b.y < a.y ? -1 : 1;
  const rect = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(b.x - a.x), height: Math.abs(b.y - a.y) };
  return (
    <>
      <View ref={start} collapsable={false} style={StyleSheet.absoluteFill} />
      <View ref={end} collapsable={false} style={StyleSheet.absoluteFill} />
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Rect {...rect} rx={6} fill="none" stroke={colors.text} strokeOpacity={0.7} strokeWidth={1.5} strokeDasharray="6 5" />
        <Circle cx={a.x} cy={a.y} r={5} fill={colors.text} />
        <Circle cx={b.x} cy={b.y} r={5} fill={colors.text} />
      </Svg>
      {gripped ? null : <Sweep a={a} b={b} rect={rect} />}
      {gripped ? null : <Tag at={{ x: a.x + sx * 22, y: a.y + (sy > 0 ? -TAG_H - 8 : 8) }} text={t("여기를 꾹")} side={sx > 0 ? "right" : "left"} width={width} height={height} />}
      <Tag at={{ x: b.x - sx * 22, y: b.y + (sy > 0 ? 8 : -TAG_H - 8) }} text={t("여기까지")} side={sx > 0 ? "left" : "right"} width={width} height={height} />
    </>
  );
}

type Box = { x: number; y: number; width: number; height: number };
function Sweep({ a, b, rect }: { a: XY; b: XY; rect: Box }) {
  const ms = useHandClock(FRAME_MS, STILL_MS);
  const area = useAnimatedStyle(() => ({ opacity: frameHand(ms.get())[0], transform: [{ scale: frameHand(ms.get())[2] }] }));
  return (
    <>
      <Animated.View
        style={[
          styles.area,
          { left: rect.x, top: rect.y, width: rect.width, height: rect.height, transformOrigin: [a.x - rect.x, a.y - rect.y, 0] },
          area,
        ]}
      />
      <Hand ms={ms} moves={frameHand} from={a} to={b} />
    </>
  );
}

/** 자리 옆에 붙이는 짧은 말. 무대 칸에 놓을 자리가 없으면 적지 않는다: 안내 줄에도 같은 말이 있다 */
const TAG_W = 120;
function Tag({ at, text, side = "middle", width, height }: { at: XY; text: string; side?: "left" | "middle" | "right"; width: number; height: number }) {
  if (at.y < 0 || at.y + TAG_H > height) return null;
  const want = side === "left" ? at.x - TAG_W : side === "right" ? at.x : at.x - TAG_W / 2;
  const left = Math.max(4, Math.min(width - TAG_W - 4, want));
  return (
    <View style={[styles.tagBox, { left, top: at.y, alignItems: side === "left" ? "flex-end" : side === "right" ? "flex-start" : "center" }]}>
      <View style={styles.tag}>
        <Text style={styles.tagText} numberOfLines={1} allowFontScaling={false}>
          {text}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ghost: { position: "absolute" },
  area: { position: "absolute", borderRadius: 6, backgroundColor: "rgba(242,242,243,0.14)" },
  tagBox: { position: "absolute", width: TAG_W },
  tag: { height: TAG_H, paddingHorizontal: 10, justifyContent: "center", borderRadius: radius.pill, backgroundColor: colors.text },
  tagText: { color: colors.bg, fontSize: 12, fontWeight: "700" },
});
