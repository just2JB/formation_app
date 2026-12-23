import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Animated, Easing, Platform, type StyleProp, type ViewStyle } from "react-native";

const EASE_OUT = Easing.bezier(0, 0, 0.58, 1);

type Props = { from: number; ms: number; style?: StyleProp<ViewStyle>; children: ReactNode; pointerEvents?: ViewStyle["pointerEvents"] };

/** 웹 fmMotionReveal · fmMotionDrop · fmMotionRise · fmMotionFade(from 0): 투명 + 살짝 옮겨진 곳에서 제자리로 */
export function Reveal({ from, ms, style, children, pointerEvents }: Props) {
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const run = Animated.timing(a, { toValue: 1, duration: ms, easing: EASE_OUT, useNativeDriver: Platform.OS !== "web" });
    run.start();
    return () => run.stop();
  }, [a, ms]);
  const motion = useMemo(
    () => ({ opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }),
    [a, from],
  );
  return (
    <Animated.View style={[style, motion]} pointerEvents={pointerEvents}>
      {children}
    </Animated.View>
  );
}
