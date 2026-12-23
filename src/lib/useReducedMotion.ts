import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** 기기 설정에서 동작 줄이기를 켰는지 */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      (on) => alive && setReduced(on),
      () => {},
    );
    const listening = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {
      alive = false;
      listening.remove();
    };
  }, []);
  return reduced;
}
