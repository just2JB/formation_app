import { useEffect, useMemo, useState } from "react";
import { Animated, Easing, Platform } from "react-native";
import { springTiming } from "@/lib/motion/spring";
import { isReducedMotion, useReducedMotion } from "./useReducedMotion";

/** 누른 동안의 모양: 가로 · 세로 배율과 흐린 정도. 작은 것일수록 많이 눌린다 */
const FEELS = {
  icon: { x: 1.14, y: 0.74, dim: 0.6 },
  tab: { x: 1.14, y: 0.74, dim: 1 },
  chip: { x: 1.07, y: 0.8, dim: 1 },
  wide: { x: 1.025, y: 0.86, dim: 1 },
  row: { x: 1.02, y: 0.82, dim: 1 },
  card: { x: 0.97, y: 0.95, dim: 1 },
};
export type Feel = keyof typeof FEELS;

/** 동작 줄이기를 켠 기기에서는 모양을 두고 흐리게만 */
const STILL_DIM = 0.6;
/** 되튀며 이만큼 다시 눌리는 동안에는 흐려지지 않는다 */
const REBOUND = 0.25;

const useNativeDriver = Platform.OS !== "web";
const DOWN = { toValue: 1, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver };
/** 가로와 세로가 엇갈려 출렁여야 떡처럼 보인다 */
const BACK_X = { toValue: 0, ...springTiming({ hz: 2.6, over: 0.42 }), useNativeDriver };
const BACK_Y = { toValue: 0, ...springTiming({ hz: 3.4, over: 0.42 }), useNativeDriver };

/** 가로 · 세로로 눌린 정도. 0: 그대로, 1: 다 눌림 */
function createSquish() {
  const x = new Animated.Value(0);
  const y = new Animated.Value(0);
  let down = false;
  const press = () => {
    down = true;
    Animated.parallel([Animated.timing(x, DOWN), Animated.timing(y, DOWN)]).start();
  };
  const release = () => {
    if (!down) return;
    down = false;
    Animated.parallel([Animated.timing(x, BACK_X), Animated.timing(y, BACK_Y)]).start();
  };
  /** 누르지 않았는데 방금 뗀 것처럼 */
  const bounce = () => {
    if (isReducedMotion()) return;
    x.setValue(1);
    y.setValue(1);
    down = true;
    release();
  };
  return { x, y, press, release, bounce };
}

/** 누르면 납작하게 눌렸다가, 떼면 출렁이며 돌아오는 모양. locked: 누르는 사이에 잠기면 바로 돌아온다 */
export function useSquish(feel: Feel, locked = false) {
  const [{ x, y, press, release, bounce }] = useState(createSquish);
  const still = useReducedMotion();
  useEffect(() => {
    if (locked) release();
  }, [locked, release]);
  const style = useMemo(() => {
    const shape = FEELS[feel];
    const to = (value: Animated.Value, pressed: number) => value.interpolate({ inputRange: [0, 1], outputRange: [1, pressed] });
    return {
      opacity: x.interpolate({ inputRange: [REBOUND, 1], outputRange: [1, still ? STILL_DIM : shape.dim], extrapolate: "clamp" }),
      transform: still ? [] : [{ scaleX: to(x, shape.x) }, { scaleY: to(y, shape.y) }],
    };
  }, [feel, still, x, y]);
  return { style, press, release, bounce };
}
