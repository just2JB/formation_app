import { useCallback, useSyncExternalStore } from "react";
import type { StageFrame, StageFrames } from "@/model/stageFrames";
import type { Ticker } from "@/model/ticker";

const never = () => () => {};
const none = () => null;

/** 지금 무대 모습. 재생 · 이동 중에는 프레임마다 다시 그리므로 꼭 필요한 작은 조각에서만 쓴다. frames 가 없으면 구독하지 않는다 */
export function useStageFrame(frames: StageFrames | null): StageFrame | null {
  const read = frames?.get ?? none;
  return useSyncExternalStore(frames?.subscribe ?? never, read, read);
}

/** 무대 모습에서 뽑은 값이 바뀔 때만 다시 그린다 */
export function useFrameValue<T extends string | number | boolean | null>(
  frames: StageFrames | null,
  pick: (frame: StageFrame) => T,
  rest: T,
): T {
  const read = () => (frames ? pick(frames.get()) : rest);
  return useSyncExternalStore(frames?.subscribe ?? never, read, read);
}

/** 그리는 데 오래 걸리는 것(동선)은 ms 마다 한 번만. 움직임이 끝나면 마지막 모습을 꼭 그린다 */
export function useSlowStageFrame(frames: StageFrames, ms: number): StageFrame {
  const subscribe = useCallback(
    (fn: () => void) => {
      let last = 0;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const run = () => {
        timer = null;
        last = performance.now();
        fn();
      };
      const off = frames.subscribe(() => {
        if (timer) return;
        const left = last + ms - performance.now();
        if (left <= 0) run();
        else timer = setTimeout(run, left);
      });
      return () => {
        off();
        if (timer) clearTimeout(timer);
      };
    },
    [frames, ms],
  );
  return useSyncExternalStore(subscribe, frames.get, frames.get);
}

/** 첫 박마다 무대 테두리를 반짝이기: 재생 위치 ms 가 첫 박 안인지 */
export type Flash = { time: Ticker; on: (ms: number) => boolean };

export function useFlash(flash: Flash | null): boolean {
  const read = () => (flash ? flash.on(flash.time.get()) : false);
  return useSyncExternalStore(flash?.time.subscribe ?? never, read, read);
}
