import { useTicker } from "@/lib/hooks/useTicker";
import { gridSectionAt } from "@/model/formationModel";
import type { Ticker } from "@/model/ticker";
import type { TempoGrid } from "@/model/types";

/** 지금 재생 위치의 BPM. 템포를 정하지 않았으면 null */
export function useBpmNow(time: Ticker, grid: TempoGrid | null) {
  return useTicker(time, (t) => (grid ? grid[gridSectionAt(t, grid)].bpm : null));
}
