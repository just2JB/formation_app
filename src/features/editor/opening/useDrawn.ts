import { useDeferredValue, useEffect, useState } from "react";
import { isReducedMotion } from "@/lib/hooks/useReducedMotion";

/** 덮개의 표시가 처음으로 빠르게 움직이는 때를 넘기려고 늦추는 ms */
const RUSH_MS = 200;
/** 앱을 켜고 한 번이라도 그려 봤는지 */
let warm = false;

/**
 * 덮개 아래에 편집기를 그렸는지. shown: 덮개가 화면에 나왔는지 · opened: 대형을 받았는지.
 * 편집기가 끼워지는 순간에는 화면이 잠깐 멈춘다. 표시가 한창 움직이는 중에 멈추면 눈에 띄므로, 거의 다 섰을 때 끼워지게 늦게 그린다.
 * 앱을 켜고 처음 그릴 때는 그보다 오래 걸려서 늦출 것이 없다.
 */
export function useDrawn(shown: boolean, opened: boolean) {
  const [calm, setCalm] = useState(false);
  useEffect(() => {
    if (!shown) return undefined;
    const timer = setTimeout(() => setCalm(true), warm && !isReducedMotion() ? RUSH_MS : 0);
    return () => clearTimeout(timer);
  }, [shown]);
  const ready = calm && opened;
  const drawn = useDeferredValue(ready, false);
  useEffect(() => {
    if (drawn) warm = true;
  }, [drawn]);
  return ready && drawn;
}
