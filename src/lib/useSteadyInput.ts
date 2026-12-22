import { Platform, useWindowDimensions } from "react-native";

/**
 * selectTextOnFocus 입력칸의 높이를 안드로이드에서만 고정한다 (natural = 글자 크기 1배에서 한글이 들어갔을 때 높이).
 * React Native 0.88 안드로이드 입력칸(ReactEditText)은 포커스를 받은 뒤 처음 배치될 때 글자를 전체 선택한다.
 * 한글 이름을 영문으로 고쳐 쓰면 첫 글자에서 줄 높이가 달라져 그때 배치가 일어나고, 다음 글자가 첫 글자를 덮어쓴다.
 */
export function useSteadyInput(natural: number): { height: number } | null {
  const { fontScale } = useWindowDimensions();
  return Platform.OS === "android" ? { height: Math.ceil(natural * Math.max(1, fontScale)) } : null;
}
