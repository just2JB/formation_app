import { useCallback } from "react";
import { useLatest } from "./useLatest";

/** 늘 같은 함수. 부르면 마지막으로 그린 화면의 fn 이 돈다: 누름 · 끌기처럼 그린 뒤에 부르는 함수에만 쓴다 */
export function useEvent<A extends unknown[], R>(fn: (...args: A) => R) {
  const fnRef = useLatest(fn);
  return useCallback((...args: A): R => fnRef.current(...args), [fnRef]);
}
