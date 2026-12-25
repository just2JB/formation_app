import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Platform } from "react-native";

/** 앞뒤 회전 · 좌우 반전 전환 (웹 12-selection.css .fmStage--animRot · --animMir): 뒤집히기 전 모습에서 제자리로 */
export function useOrientAnim(flipped: boolean, mirrored: boolean) {
  const [a] = useState(() => new Animated.Value(1));
  const last = useRef({ flipped, mirrored });
  const [kind, setKind] = useState<"rot" | "mir" | null>(null);
  // 새 방향을 처음 그리는 순간부터 돌아간 모습이어야 깜빡이지 않는다 → 화면에 올리기 전에 되감는다
  useLayoutEffect(() => {
    const was = last.current;
    if (was.flipped === flipped && was.mirrored === mirrored) return undefined;
    const next = was.flipped !== flipped ? "rot" : "mir";
    last.current = { flipped, mirrored };
    setKind(next);
    a.setValue(0);
    const run = Animated.timing(a, {
      toValue: 1,
      duration: next === "rot" ? 500 : 450,
      easing: Easing.bezier(0.3, 0.7, 0.2, 1),
      useNativeDriver: Platform.OS !== "web",
    });
    run.start(({ finished }) => finished && setKind(null));
    return () => run.stop();
  }, [a, flipped, mirrored]);
  return useMemo(() => {
    if (kind === "rot") return { transform: [{ rotate: a.interpolate({ inputRange: [0, 1], outputRange: ["-180deg", "0deg"] }) }] };
    if (kind === "mir") return { transform: [{ scaleX: a.interpolate({ inputRange: [0, 1], outputRange: [-1, 1] }) }] };
    return null;
  }, [a, kind]);
}
