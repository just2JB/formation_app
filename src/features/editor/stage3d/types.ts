import type { ReactNode } from "react";
import type { StageFrames } from "@/model/stageFrames";
import type { CurveBend, Curves, Dancer, Positions, StageSpec, XY } from "@/model/types";
import type { CurveWhich, FacingRing, Shift } from "../stage/types";
import type { Flash } from "../stage/useStageFrame";

export type Formation3DProps = {
  stage: StageSpec;
  dancers: Dancer[];
  /** 보일 자리. 재생 · 이동 중에는 화면을 다시 그리지 않고 장면에 바로 넣는다 */
  frames: StageFrames;
  selectedIds: string[];
  /** 사람(또는 빈 곳 = null)을 눌렀을 때. additive: 더하기 · 빼기 */
  onSelect: (id: string | null, additive: boolean) => void;
  ghost?: Positions | null;
  curves?: Curves | null;
  nextGhost?: Positions | null;
  nextFrom?: Positions | null;
  nextCurves?: Curves | null;
  facingRing?: FacingRing | null;
  facingPanel?: ReactNode;
  /** 사람 끌어 옮기기 (평면 무대와 같은 약속). 없으면 못 옮긴다 */
  onDragMove?: (by: Shift, grabbedId: string, ids: string[]) => void;
  onDragEnd?: () => void;
  /** 빈 곳을 꾹 누른 다음 끌어서 고른 사람들 */
  onSelectArea?: (ids: string[]) => void;
  /** 동선 휘기 (평면 무대와 같은 약속). 없으면 손잡이 없음 */
  onCurveMove?: (which: CurveWhich, dancerId: string, bend: CurveBend) => void;
  onCurveEnd?: () => void;
  onCurveLongPress?: (which: CurveWhich, dancerId: string, isTwoPoint: boolean) => void;
  /** 1박 테두리 깜빡임 */
  flash?: Flash | null;
};

/** 영역 고르기: 꾹 눌러 준비된 자리 → 끄는 상자의 두 꼭짓점 (무대 안 px) */
export type AreaMark = { armed: XY } | { from: XY; to: XY } | null;
