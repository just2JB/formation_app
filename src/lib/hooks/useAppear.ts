import { useEffect, useState } from "react";
import { Animated, Easing, Platform } from "react-native";

const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

/** 창 · 메뉴 · 말풍선이 나타날 때 한 번 0 → 1 로 움직이는 값. on 이 참이 되면 시작한다 */
export function useAppear(ms: number, on = true) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!on) return undefined;
    const run = Animated.timing(value, { toValue: 1, duration: ms, easing: EASE_OUT, useNativeDriver: Platform.OS !== "web" });
    run.start();
    return () => run.stop();
  }, [value, ms, on]);
  return value;
}
