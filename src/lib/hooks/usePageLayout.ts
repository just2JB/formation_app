import { useWindowDimensions } from "react-native";
import type { EdgeInsets } from "react-native-safe-area-context";
import { useEditorLayout } from "./useEditorLayout";
import { useBarInsets } from "./useKeyboardInset";

/** 왼쪽에 세운 탭 막대의 폭 (안전 영역은 빼고) */
export const RAIL_W = 80;
/** 아래에 둔 탭 막대의 높이 (안전 영역은 빼고) */
export const BAR_H = 56;

/** 내용을 놓을 수 있는 자리. insets: 아직 비켜야 하는 노치 · 시스템 막대 */
export type PageLayout = { width: number; height: number; insets: EdgeInsets };

/** 탭 막대를 왼쪽에 세우는 화면인지: 태블릿과 폰 가로 */
export function useRail(): boolean {
  const { wide, land } = useEditorLayout();
  return wide || land;
}

/** 탭 막대가 없는 화면의 자리 */
export function useScreenLayout(): PageLayout {
  const { width, height } = useWindowDimensions();
  return { width, height, insets: useBarInsets() };
}

/** 탭 안에 있는 화면의 자리: 탭 막대가 이미 비킨 쪽의 안전 영역은 0 */
export function usePageLayout(): PageLayout {
  const rail = useRail();
  const { width, height, insets } = useScreenLayout();
  return rail
    ? { width: width - RAIL_W - insets.left, height, insets: { ...insets, left: 0 } }
    : { width, height: height - BAR_H - insets.bottom, insets: { ...insets, bottom: 0 } };
}
