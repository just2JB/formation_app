import { useLayoutEffect, useRef } from "react";

/** 늘 마지막 값이 든 ref: 한 번 만들어 두는 함수(타이머 · 손짓)가 지금 값을 볼 때 */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
