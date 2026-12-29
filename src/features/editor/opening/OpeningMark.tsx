import { memo, useEffect, useMemo, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";
import { springTrack } from "@/lib/motion/spring";
import { colors } from "@/lib/theme";
import { DOT, POSE_BOX, POSES } from "./markPoses";

const useNativeDriver = Platform.OS !== "web";

const SPRING = { hz: 2.3, over: 0.16 };
/** 다음 대형으로 옮겨 서는 데 쓰는 초 · 그 전에 서 있는 초 · 가까이 갈 사람은 이만큼 늦게 떠나서 모두 함께 선다 */
const STEP_SEC = 0.8;
const HOLD_SEC = 0.14;
const LATE_SEC = 0.06;
const STEPS = POSES.length - 1;
/** 움직이기 시작해서 첫 대형으로 다 선 것으로 보일 때까지 (ms) */
export const FIRST_POSE_MS = 600;

const FRONT_COLOR = "#ff655c";
const FRONT = POSES[0].length - 1;

/** 사람마다, 시계가 한 바퀴(0 → 1) 도는 동안 서는 자리 */
const WAYS = POSES[0].map((_, person) => {
  const way = { inputRange: [] as number[], x: [] as number[], y: [] as number[] };
  for (let step = 0; step < STEPS; step += 1) {
    const [from, to] = [POSES[step], POSES[step + 1]];
    const far = from.map(([x, y], i) => Math.hypot(to[i][0] - x, to[i][1] - y));
    const wait = HOLD_SEC + LATE_SEC * (1 - far[person] / Math.max(...far));
    const { inputRange, at } = springTrack(SPRING, wait, STEP_SEC);
    way.inputRange.push(...inputRange.map((when) => (step + when) / STEPS));
    const [[x, y], [toX, toY]] = [from[person], to[person]];
    way.x.push(...at.map((p) => x + (toX - x) * p));
    way.y.push(...at.map((p) => y + (toY - y) * p));
  }
  return way;
});

type Props = {
  /** 점의 지름 (px) */
  dot: number;
  moving: boolean;
};

/** 기다리는 표시: 앱 아이콘처럼 ▶ 로 선 여섯 사람이 대형을 바꿔 선다. 멈춰 있으면 ▶ 그대로다 */
export const OpeningMark = memo(function OpeningMark({ dot, moving }: Props) {
  const [clock] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!moving) return undefined;
    const round = { toValue: 1, duration: STEPS * STEP_SEC * 1000, easing: Easing.linear, useNativeDriver };
    const loop = Animated.loop(Animated.timing(clock, round));
    loop.start();
    return () => loop.stop();
  }, [clock, moving]);

  const scale = dot / DOT;
  const looks = useMemo(
    () =>
      WAYS.map(({ inputRange, x, y }, person) => ({
        width: dot,
        height: dot,
        margin: -dot / 2,
        borderRadius: dot / 2,
        backgroundColor: person === FRONT ? FRONT_COLOR : colors.text,
        transform: [
          { translateX: clock.interpolate({ inputRange, outputRange: x.map((at) => at * scale) }) },
          { translateY: clock.interpolate({ inputRange, outputRange: y.map((at) => at * scale) }) },
        ],
      })),
    [clock, dot, scale],
  );
  return (
    <View style={{ width: POSE_BOX.w * scale, height: POSE_BOX.h * scale }}>
      {looks.map((look, person) => (
        <Animated.View key={person} style={[styles.dot, look]} />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  dot: { position: "absolute", left: "50%", top: "50%" },
});
