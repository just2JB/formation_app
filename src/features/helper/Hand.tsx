import { useEffect } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { useReducedMotion } from "@/lib/hooks/useReducedMotion";
import { colors } from "@/lib/theme";
import { HAND, HAND_BOX } from "@/model/hand";
import type { XY } from "@/model/types";

/** 누르기 전에 손이 떠 있는 거리 */
const HOVER = 7;
/** 누른 자리의 둥근 표시 */
const PRESS = 44;

/**
 * 손이 되풀이하는 동작의 때 (ms). 움직임 줄이기에서는 still 에 멈춰 있다.
 * wait: 도우미가 날아와 앉을 때까지
 */
export function useHandClock(length: number, still: number, wait = 350): SharedValue<number> {
  const quiet = useReducedMotion();
  const ms = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(ms);
    ms.set(quiet ? still : 0);
    if (quiet) return undefined;
    ms.set(withDelay(wait, withRepeat(withTiming(length, { duration: length, easing: Easing.linear }), -1)));
    return () => cancelAnimation(ms);
  }, [length, ms, quiet, still, wait]);
  return ms;
}

type Props = {
  ms: SharedValue<number>;
  /** [나타난 정도, 눌린 정도, 간 만큼, 꾹 누른 정도] (model/coach.js) */
  moves: (ms: number) => number[];
  /** 손가락 끝이 가는 길 */
  from: XY;
  to: XY;
  /** 손을 돌리는 각도: 화면 아래쪽 끝에서는 옆에서 들어온다 */
  turn?: number;
};

/** 손가락으로 눌러 보이는 손. 화면에 놓이기만 하고 누를 수는 없다 */
export function Hand({ ms, moves, from, to, turn = 0 }: Props) {
  const { x, y } = from;
  const dx = to.x - x;
  const dy = to.y - y;
  const hand = useAnimatedStyle(() => {
    const [seen, down, gone] = moves(ms.get());
    return {
      opacity: seen,
      transform: [{ translateX: x + dx * gone }, { translateY: y + dy * gone }, { rotate: `${turn}deg` }, { translateX: HOVER * (1 - down) * 0.6 }, { translateY: HOVER * (1 - down) }],
    };
  });
  const press = useAnimatedStyle(() => {
    const [seen, down, gone, held] = moves(ms.get());
    return {
      opacity: seen * Math.max(down, held * (1 - held) * 4) * 0.9,
      transform: [{ translateX: x + dx * gone }, { translateY: y + dy * gone }, { scale: 0.45 + 0.55 * held }],
    };
  });
  return (
    <>
      <Animated.View style={[styles.spot, press]}>
        <View style={styles.press} />
      </Animated.View>
      <Animated.View style={[styles.spot, hand]}>
        <Svg width={HAND_BOX.w} height={HAND_BOX.h} viewBox={`${HAND_BOX.x} ${HAND_BOX.y} ${HAND_BOX.w} ${HAND_BOX.h}`} style={styles.hand}>
          <Path d={HAND} fill={colors.text} stroke={colors.bg} strokeWidth={1.6} strokeLinejoin="round" />
        </Svg>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  // 돌리고 늘리는 가운데가 손가락 끝에 오게
  spot: { position: "absolute", left: 0, top: 0, width: 0, height: 0 },
  hand: { position: "absolute", left: HAND_BOX.x, top: HAND_BOX.y },
  press: {
    position: "absolute",
    left: -PRESS / 2,
    top: -PRESS / 2,
    width: PRESS,
    height: PRESS,
    borderRadius: PRESS / 2,
    borderWidth: 2,
    borderColor: colors.text,
    backgroundColor: "rgba(242,242,243,0.18)",
  },
});
