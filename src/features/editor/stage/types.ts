/** 무대를 그리고 만질 때만 쓰는 모양. 문서의 모양은 model/types.ts */

/** 고른 사람에게 오는 길(prev)인지, 떠나는 길(next)인지 */
export type CurveWhich = "prev" | "next";

/** 방향 원: 고른 사람들 · 공통 방향(다르면 null) · 돌리기 (start → move… → end) */
export type FacingRing = {
  ids: string[];
  facing: number | null;
  onRotate: (deg: number | null, phase: "start" | "move" | "end") => void;
};

/** 끌기: 잡은 자리에서 끈 만큼 (저장 좌표, m) */
export type Shift = { dx: number; dy: number };

/** 저장 좌표(가로 또는 세로)를 화면 방향으로 */
export type CoordFn = (v: number) => number;

export type StageShapeResult = {
  bounds: { x0: number; y0: number; x1: number; y1: number };
  floor: { x0: number; y0: number; x1: number; y1: number } | null;
  thrust: { x: number; width: number; depth: number } | null;
};

/** 눌러서 고정한 거리 강조선 */
export type DistPin = { axis: "x" | "y"; at: number } | null;

/** 가로 · 세로 거리 눈금 */
export type DistanceMarks = {
  xs: { x: number; label: number; key: string }[];
  ys: { y: number; label: number }[];
};
