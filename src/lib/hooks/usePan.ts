import { useState } from "react";
import { PanResponder, type GestureResponderHandlers, type PanResponderCallbacks } from "react-native";
import { useLatest } from "./useLatest";

/** 누르자마자 잡고, 잡은 뒤에는 바깥 스크롤에 내주지 않는다 */
const GRAB: PanResponderCallbacks = {
  onStartShouldSetPanResponder: () => true,
  onMoveShouldSetPanResponder: () => true,
  onPanResponderTerminationRequest: () => false,
};

/**
 * 끌기 처리. 뷰에 {...pan} 으로 펼친다.
 * PanResponder 는 한 번만 만들고(그릴 때마다 만들면 버리는 일이 되고, 끄는 도중에 바뀌면 하던 끌기가 끊긴다)
 * 부르면 마지막으로 그린 화면의 함수가 돈다. 받을 이벤트의 종류는 처음 그릴 때 정해진다.
 */
export function usePan(callbacks: PanResponderCallbacks): GestureResponderHandlers {
  const latestRef = useLatest<Record<string, unknown>>({ ...GRAB, ...callbacks });
  const [pan] = useState(() => {
    const names = Object.keys({ ...GRAB, ...callbacks });
    const call = (name: string) => (...args: unknown[]) => (latestRef.current[name] as (...a: unknown[]) => unknown)(...args);
    return PanResponder.create(Object.fromEntries(names.map((name) => [name, call(name)])));
  });
  return pan.panHandlers;
}
