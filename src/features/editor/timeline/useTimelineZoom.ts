import { useCallback, useRef, useState } from "react";
import type { GestureResponderEvent } from "react-native";

/** 확대 정도: 1ms 가 몇 px 인지. 1초 = 8px ~ 240px, 처음에는 40px (웹과 같다) */
const ZOOM_MIN = 0.008;
const ZOOM_MAX = 0.24;
const ZOOM_FIRST = 0.04;
const ZOOM_STEP = 1.4;
/** 두 손가락이 이보다 붙어도 이만큼 벌어진 것으로 본다: 배율이 튀지 않게 (px) */
const SPREAD_MIN = 10;

const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

const fingers = (e: GestureResponderEvent) => e.nativeEvent.touches?.length ?? 0;
const spreadOf = (e: GestureResponderEvent) => {
  const [a, b] = e.nativeEvent.touches;
  return Math.max(SPREAD_MIN, Math.abs(a.pageX - b.pageX));
};

/** 타임라인 확대 · 축소: 단추로, 두 손가락 벌리기로 */
export function useTimelineZoom() {
  const [pxPerMs, setPxPerMs] = useState(ZOOM_FIRST);
  const pinchRef = useRef<{ spread: number; zoom: number } | null>(null);
  const zoomBy = useCallback((factor: number) => setPxPerMs((z) => clampZoom(z * factor)), []);

  const pinchStart = (e: GestureResponderEvent) => {
    if (fingers(e) === 2) pinchRef.current = { spread: spreadOf(e), zoom: pxPerMs };
  };
  const pinchMove = (e: GestureResponderEvent) => {
    const pinch = pinchRef.current;
    if (pinch && fingers(e) === 2) setPxPerMs(clampZoom((pinch.zoom * spreadOf(e)) / pinch.spread));
  };
  const pinchEnd = (e: GestureResponderEvent) => {
    if (fingers(e) < 2) pinchRef.current = null;
  };

  return {
    pxPerMs,
    zoomBy,
    zoomIn: () => zoomBy(ZOOM_STEP),
    zoomOut: () => zoomBy(1 / ZOOM_STEP),
    canZoomIn: pxPerMs < ZOOM_MAX - 1e-4,
    canZoomOut: pxPerMs > ZOOM_MIN + 1e-4,
    pinchStart,
    pinchMove,
    pinchEnd,
  };
}

export type TimelineZoom = ReturnType<typeof useTimelineZoom>;
