import { useEffect, useState } from "react";
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from "react-native";

/**
 * 재생 전 카운트 숫자 (웹 .fmCountdown): 무대 위에만 덮고 누름은 막지 않는다. 취소는 재생 버튼.
 * 숫자가 바뀔 때마다 key 를 새로 줘서 처음부터 튀어나오게 한다 (웹 fmCountPop).
 */
export function CountInNumber({ value }: { value: number }) {
  const { width } = useWindowDimensions();
  // clamp(4rem, 18vw, 9rem)
  const size = Math.min(144, Math.max(64, width * 0.18));
  return (
    <View style={styles.cover} accessibilityLiveRegion="assertive">
      <Pop key={value} text={String(value)} size={size} />
    </View>
  );
}

function Pop({ text, size }: { text: string; size: number }) {
  const [pop] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const run = Animated.timing(pop, { toValue: 1, duration: 1000, easing: Easing.linear, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [pop]);
  const opacity = pop.interpolate({ inputRange: [0, 0.2, 0.85, 1], outputRange: [0, 1, 1, 0.2] });
  const scale = pop.interpolate({ inputRange: [0, 0.2, 1], outputRange: [1.4, 1, 0.9] });
  return <Animated.Text style={[styles.num, { fontSize: size, opacity, transform: [{ scale }] }]}>{text}</Animated.Text>;
}

const styles = StyleSheet.create({
  cover: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 4,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.35)",
    pointerEvents: "none",
  },
  num: { color: "#fff", fontWeight: "800", fontVariant: ["tabular-nums"] },
});
