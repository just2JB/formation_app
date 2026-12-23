import { useSyncExternalStore } from "react";

/**
 * 무대 화면 이동 · 확대 상태 (웹 FormationStage.jsx `view` 그대로: MIN 0.5 · MAX 5 · 버튼 ×1.25).
 *
 * 편집 화면 전체가 아니라 무대와 줌 숫자만 다시 그리도록 작은 외부 저장소로 둔다
 * (핀치 · 끌기 중 60Hz 로 바뀌어도 2000줄짜리 편집 화면은 그대로).
 * x · y 는 화면 px 이동량, zoom 은 배율.
 */
export const STAGE_ZOOM_MIN = 0.5;
export const STAGE_ZOOM_MAX = 5;
export const STAGE_ZOOM_STEP = 1.25;

export type StageViewState = { zoom: number; x: number; y: number };

export type StageViewStore = {
  get: () => StageViewState;
  set: (next: StageViewState) => void;
  subscribe: (fn: () => void) => () => void;
  /** 보이는 화면 가운데를 기준으로 확대 · 축소 */
  zoomBy: (factor: number) => void;
  /** 무대 전체 보기 (처음 화면) */
  reset: () => void;
};

export const clampStageZoom = (z: number) => Math.min(STAGE_ZOOM_MAX, Math.max(STAGE_ZOOM_MIN, z));

const INITIAL: StageViewState = { zoom: 1, x: 0, y: 0 };

export function createStageView(): StageViewStore {
  let state = INITIAL;
  const subs = new Set<() => void>();
  const set = (next: StageViewState) => {
    if (next.zoom === state.zoom && next.x === state.x && next.y === state.y) return;
    state = next;
    subs.forEach((fn) => fn());
  };
  return {
    get: () => state,
    set,
    subscribe: (fn) => {
      subs.add(fn);
      return () => {
        subs.delete(fn);
      };
    },
    zoomBy: (factor) => {
      const zoom = clampStageZoom(state.zoom * factor);
      if (zoom === state.zoom) return;
      // 화면 가운데의 무대 점이 그대로 있으려면 이동량도 같은 비율로
      const k = zoom / state.zoom;
      set({ zoom, x: state.x * k, y: state.y * k });
    },
    reset: () => set(INITIAL),
  };
}

export function useStageView(store: StageViewStore): StageViewState {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

/** 줌 숫자(%)만: 반올림한 값이 바뀔 때만 다시 그린다 */
export function useStageZoomPercent(store: StageViewStore): number {
  const read = () => Math.round(store.get().zoom * 100);
  return useSyncExternalStore(store.subscribe, read, read);
}
