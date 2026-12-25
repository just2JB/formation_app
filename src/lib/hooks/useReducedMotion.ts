import { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";

let reduced = false;
const watchers = new Set<() => void>();

function set(next: boolean) {
  if (next === reduced) return;
  reduced = next;
  watchers.forEach((tell) => tell());
}

// 앱이 켜져 있는 동안 계속 듣는다
AccessibilityInfo.isReduceMotionEnabled().then(set, () => {});
AccessibilityInfo.addEventListener("reduceMotionChanged", set);

function subscribe(tell: () => void) {
  watchers.add(tell);
  return () => void watchers.delete(tell);
}

/** 기기 설정에서 동작 줄이기를 켰는지. 누를 때처럼 지금 값만 필요할 때 */
export const isReducedMotion = () => reduced;

/** 바뀌면 다시 그려야 할 때 */
export const useReducedMotion = () => useSyncExternalStore(subscribe, isReducedMotion, isReducedMotion);
