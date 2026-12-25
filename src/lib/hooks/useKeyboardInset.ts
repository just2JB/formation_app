import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { Dimensions, Keyboard, LayoutAnimation, Platform, type KeyboardEvent, type TextInput } from "react-native";
import { useSafeAreaInsets, type EdgeInsets } from "react-native-safe-area-context";

/** 시스템 막대 · 노치는 이보다 작고 키보드는 이보다 크다 (dp) */
const KEYBOARD_MIN = 100;

/**
 * 키보드를 뺀 안전 영역.
 * 안드로이드에선 키보드가 올라와 있는 동안 useSafeAreaInsets · SafeAreaView 의 아래 값에 키보드 높이까지 들어와
 * (react-native-safe-area-context 5.11 · Expo Go 58 에서 24 → 336) 화면 전체가 줄어든다. 그동안은 직전 값을 그대로 쓴다.
 */
export function useBarInsets(): EdgeInsets {
  const insets = useSafeAreaInsets();
  const [last, setLast] = useState(insets);
  if (insets.bottom >= KEYBOARD_MIN) return last;
  if (last !== insets) setLast(insets);
  return insets;
}

/**
 * 키보드가 창 아래에서부터 가리는 높이 (닫혀 있으면 0).
 * 안드로이드는 edge-to-edge 라 키보드가 올라와도 창 크기가 줄지 않으므로 iOS 처럼 직접 비켜야 한다.
 * react-native-web 은 Keyboard 이벤트가 없어 늘 0 (브라우저가 입력칸을 알아서 보이게 한다).
 */
export function useKeyboardInset(): number {
  // 안드로이드 이벤트의 height 는 아래 시스템 막대를 뺀 값이라 다시 더한다
  const { bottom: bar } = useBarInsets();
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS === "web") return undefined;
    const ios = Platform.OS === "ios";
    const move = (e: KeyboardEvent, next: number) => {
      // iOS: 키보드와 같은 빠르기로 (KeyboardAvoidingView 와 같은 방법)
      if (ios && e.duration) {
        LayoutAnimation.configureNext({
          duration: Math.max(10, e.duration),
          update: { duration: Math.max(10, e.duration), type: LayoutAnimation.Types.keyboard },
        });
      }
      setHeight(next);
    };
    const subs = ios
      ? [
          Keyboard.addListener("keyboardWillChangeFrame", (e) =>
            move(e, Math.max(0, Dimensions.get("window").height - e.endCoordinates.screenY)),
          ),
          Keyboard.addListener("keyboardWillHide", (e) => move(e, 0)),
        ]
      : [
          Keyboard.addListener("keyboardDidShow", (e) => move(e, e.endCoordinates.height + bar)),
          Keyboard.addListener("keyboardDidHide", (e) => move(e, 0)),
        ];
    return () => subs.forEach((s) => s.remove());
  }, [bar]);
  return height;
}

/**
 * 창(Modal)이 열리면 입력칸에 커서를 두고 키보드를 올린다.
 * 안드로이드는 창이 아직 포커스를 받기 전이라 autoFocus 로는 커서만 생기고 키보드가 안 올라온다.
 * 그래서 안드로이드만 창이 뜬 뒤(onShow)에 focus 한다.
 */
export function useModalFocus() {
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onShow = useCallback(() => {
    if (Platform.OS !== "android") return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => ref.current?.focus(), MODAL_FOCUS_MS);
  }, []);
  return { ref, onShow, autoFocus: Platform.OS !== "android" };
}

/** onShow 뒤 창이 포커스를 받을 때까지 */
const MODAL_FOCUS_MS = 100;
