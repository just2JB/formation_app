import { memo, type ComponentProps } from "react";
import { BeatDock } from "@/components/BeatDock";
import type { TempoGrid } from "@/components/BeatWave";
import { useTicker } from "@/lib/useTicker";
import { gridCount, gridIndexAt, gridTime } from "@/model/formationModel";
import type { Ticker } from "@/model/ticker";

/** 몇 번째 8카운트의 몇 박인지. 곡이 시작하기 전 박은 세지 않는다 (웹 beatNow) */
function countOf(index: number, grid: TempoGrid) {
  return gridTime(index, grid) >= 0 ? (gridCount(index, grid) as { eight: number; beat: number }) : null;
}

/** 8카운트의 첫 박 안인지 (무대 테두리 반짝이기) */
export const onFirstBeat = (ms: number, grid: TempoGrid) => countOf(gridIndexAt(ms, grid), grid)?.beat === 1;

type Props = Omit<ComponentProps<typeof BeatDock>, "eight" | "beat"> & {
  time: Ticker;
  /** 박 계산표 (안 세는 중이면 null) */
  grid: TempoGrid | null;
};

/** 무대 오른쪽 위 박자 카운트. 박이 바뀔 때만 다시 그린다 */
export const LiveBeat = memo(function LiveBeat({ time, grid, ...dock }: Props) {
  const index = useTicker(time, (t) => (grid ? gridIndexAt(t, grid) : 0));
  const count = grid ? countOf(index, grid) : null;
  // 첫 8카운트 앞의 박은 몇 번째인지 비운다
  return <BeatDock {...dock} eight={count && count.eight >= 1 ? count.eight : null} beat={count?.beat ?? null} />;
});
