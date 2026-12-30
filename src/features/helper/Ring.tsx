import { memo, useEffect, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { isReducedMotion } from "@/lib/hooks/useReducedMotion";
import { RING_ROOM, ringLines, type RingLine, type RingLook } from "@/model/ring";

/** 감쌀 테두리(가운데 · 크기 · 모서리)와 캐릭터가 앉을 자리 */
export type RingTarget = { box: { x: number; y: number; w: number; h: number; r: number }; side: "top" | "bottom"; fx: number };

/** 앉은 자리에서 맞은편까지 다 그어지기까지 · 사라지기까지 */
const DRAW_MS = 340;
const OUT_MS = 110;

type LineProps = { lines: RingLine[]; color: string };
export const RingLines = ({ lines, color }: LineProps) =>
  lines.map(({ d, width, color: own, opacity, dash }, i) => (
    <Path key={i} d={d} fill="none" stroke={own ?? color} strokeWidth={width} strokeOpacity={opacity} strokeDasharray={dash} strokeLinecap="round" strokeLinejoin="round" />
  ));

type Props = { color: string; look: RingLook; /** 없으면 사라진다 */ target: RingTarget | null };

/**
 * 버튼에 두른 테두리. 캐릭터가 앉은 자리에서 양옆으로 그어지고, 그 자리에서 사라진다. 다른 버튼으로 옮겨 가지 않는다.
 * 그림은 한 번만 그려 두고, 가린 뷰를 옮겨서 보인다: 프레임마다 그림을 다시 만들지 않는다.
 */
export function Ring({ color, look, target }: Props) {
  const [kept, setKept] = useState(target);
  if (target && target !== kept) setKept(target);
  const seen = useSharedValue(0);
  const drawn = useSharedValue(0);
  useEffect(() => {
    if (!target) {
      seen.set(withTiming(0, { duration: OUT_MS }));
      return;
    }
    seen.set(1);
    drawn.set(isReducedMotion() ? 1 : 0);
    drawn.set(withTiming(1, { duration: DRAW_MS, easing: Easing.out(Easing.cubic) }));
  }, [target, seen, drawn]);
  const shown = useAnimatedStyle(() => ({ opacity: seen.get() }));
  if (!kept) return null;

  const { box, side, fx } = kept;
  const w = Math.ceil(box.w) + RING_ROOM * 2;
  const h = Math.ceil(box.h) + RING_ROOM * 2;
  const seam = Math.round(RING_ROOM + box.w * fx);
  const art = { color, look, w: box.w, h: box.h, r: box.r, drawn };
  return (
    <Animated.View key={`${side}${box.x},${box.y}`} style={[styles.box, { left: box.x - w / 2, top: box.y - h / 2, width: w, height: h }, shown]}>
      <Half {...art} from={0} to={seam} />
      <Half {...art} from={seam} to={w} right />
    </Animated.View>
  );
}

type HalfProps = { color: string; look: RingLook; w: number; h: number; r: number; drawn: SharedValue<number>; from: number; to: number; right?: boolean };
/** 앉은 자리의 왼쪽이나 오른쪽. 가린 뷰가 밖으로 걷히는 만큼 안의 그림을 되돌려 놓아서, 그림은 제자리에 있다 */
const Half = memo(function Half({ color, look, w, h, r, drawn, from, to, right = false }: HalfProps) {
  const lines = useMemo(() => ringLines(look, { w, h, r }), [look, w, h, r]);
  // 두 쪽이 맞닿은 데가 벌어져 보이지 않게 조금 겹친다
  const left = right ? from - 0.5 : from;
  const width = to - from + 0.5;
  const height = Math.ceil(h) + RING_ROOM * 2;
  const away = right ? -width : width;
  const cover = useAnimatedStyle(() => ({ transform: [{ translateX: away * (1 - drawn.get()) }] }));
  const still = useAnimatedStyle(() => ({ transform: [{ translateX: -away * (1 - drawn.get()) }] }));
  const size = { width, height };
  return (
    <Animated.View style={[styles.cover, size, { left }, cover]}>
      <Animated.View style={[size, still]}>
        <Svg {...size} viewBox={`${left - Math.ceil(w) / 2 - RING_ROOM} ${-height / 2} ${width} ${height}`}>
          <RingLines lines={lines} color={color} />
        </Svg>
      </Animated.View>
    </Animated.View>
  );
});

const SAMPLE = { w: 48, h: 28, r: 14 };
const VIEW = { w: SAMPLE.w + RING_ROOM * 2, h: SAMPLE.h + RING_ROOM * 2 };
/** 설정에서 고르는 테두리의 견본 */
export const RingSample = memo(function RingSample({ look, color, width }: { look: RingLook; color: string; width: number }) {
  return (
    <View>
      <Svg width={width} height={(width * VIEW.h) / VIEW.w} viewBox={`${-VIEW.w / 2} ${-VIEW.h / 2} ${VIEW.w} ${VIEW.h}`}>
        <RingLines lines={ringLines(look, SAMPLE)} color={color} />
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({ box: { position: "absolute" }, cover: { position: "absolute", top: 0, overflow: "hidden" } });
