import { useEffect, useState } from "react";
import { Animated, Platform } from "react-native";

/** 화면에서 두세 장이 지나는 시간 (ms). 네이티브의 시계는 앞 장을 다 그려야 넘어가므로, 이만큼 갔으면 첫 장은 나와 있다 */
const FEW_FRAMES_MS = 50;

/**
 * 이 화면의 첫 장이 실제로 나왔는지.
 * 앱을 켜고 처음 열 때는 첫 장을 그리는 데 오래 걸린다. 그 전에 시계를 돌리면 움직임의 앞부분이 보이지 않는다.
 */
export function useShown() {
  const [shown, setShown] = useState(false);
  const [clock] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const frames = Animated.timing(clock, { toValue: 1, duration: FEW_FRAMES_MS, useNativeDriver: Platform.OS !== "web" });
    frames.start(({ finished }) => finished && setShown(true));
    return () => frames.stop();
  }, [clock]);
  return shown;
}
