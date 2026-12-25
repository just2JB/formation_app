import * as Haptics from "expo-haptics";

/** 꾹 누르기가 먹었다고 알리는 가벼운 진동 한 번 */
export function buzz() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** 이만큼 누르고 있으면 꾹 누르기 */
export const LONG_PRESS_MS = 500;
