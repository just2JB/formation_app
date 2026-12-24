import { useEffect, useRef, useState, type ComponentRef } from "react";
import type { View } from "react-native";
import { useEvent } from "@/lib/hooks/useEvent";
import { usePan } from "@/lib/hooks/usePan";
import type { XY } from "@/model/types";
import { useStageMouse } from "../ui/pointerInput";
import { createStageGestures, type StageHandlers } from "./stageGestures";
import type { StageLayout } from "./stageLayout";
import type { DistPin } from "./types";

/** 평면 무대의 손짓을 무대 뷰에 잇는다. 손짓하는 동안 덧그릴 것(영역 상자 · 준비 표시 · 방향 원을 잡은 자리 · 거리 강조선)은 여기서 들고 있다 */
export function useStageGestures(layout: StageLayout, handlers: StageHandlers) {
  const [distPin, setDistPin] = useState<DistPin>(null);
  const [marquee, setMarquee] = useState<{ a: XY; b: XY } | null>(null);
  const [armedAt, setArmedAt] = useState<XY | null>(null);
  const [ringTouch, setRingTouch] = useState<XY | null>(null);

  const readLayout = useEvent(() => layout);
  const readHandlers = useEvent(() => handlers);
  const [gestures] = useState(() =>
    createStageGestures(readLayout, readHandlers, { setDistPin, setMarquee, setArmedAt, setRingTouch }),
  );
  const pan = usePan(gestures.pan);
  const touchRef = useRef<ComponentRef<typeof View>>(null);
  useStageMouse(touchRef, gestures.mouse);
  useEffect(() => gestures.dispose, [gestures]);

  return { touchRef, pan, distPin, marquee, armedAt, ringTouch };
}
