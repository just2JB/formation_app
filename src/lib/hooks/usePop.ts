import { useEffect, useMemo, useState } from "react";
import { Animated, Platform } from "react-native";
import { springTiming } from "@/lib/motion/spring";
import { useAppear } from "./useAppear";
import { useReducedMotion } from "./useReducedMotion";

const useNativeDriver = Platform.OS !== "web";
/** 옆으로 먼저 퍼지고 세로로는 조금 늦게 늘어난다 */
const WIDE = { toValue: 1, ...springTiming({ hz: 3, over: 0.14 }), useNativeDriver };
const TALL = { toValue: 1, ...springTiming({ hz: 2.4, over: 0.18 }), useNativeDriver };

/** 튀어나오기 전의 가로 · 세로 크기. 가운데 뜨는 창은 조금만 튄다 (웹 utils/jelly.js 와 같다) */
const SMALL = { menu: { x: 0.5, y: 0.35 }, dialog: { x: 0.92, y: 0.82 } };

/** 메뉴 · 창이 뜨는 모양. jelly: from 에서 떡처럼 튀어나온다 (메뉴는 누른 자리). 아니면 제자리에서 조용히 나타난다 */
export function usePop(jelly: boolean, from: string, kind: keyof typeof SMALL = "menu") {
  const bouncy = !useReducedMotion() && jelly;
  const seen = useAppear(bouncy ? 90 : 140);
  const [x] = useState(() => new Animated.Value(0));
  const [y] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!bouncy) return undefined;
    const run = Animated.parallel([Animated.timing(x, WIDE), Animated.timing(y, TALL)]);
    run.start();
    return () => run.stop();
  }, [bouncy, x, y]);
  return useMemo(() => {
    const grow = (value: Animated.Value, small: number) => value.interpolate({ inputRange: [0, 1], outputRange: [small, 1] });
    return bouncy
      ? { opacity: seen, transformOrigin: from, transform: [{ scaleX: grow(x, SMALL[kind].x) }, { scaleY: grow(y, SMALL[kind].y) }] }
      : { opacity: seen, transform: [{ scale: grow(seen, 0.94) }] };
  }, [bouncy, from, kind, seen, x, y]);
}
