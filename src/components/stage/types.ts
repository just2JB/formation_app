export type Point = { x: number; y: number; facing?: number; level?: number };
export type Dancer = {
  id: string;
  name: string;
  color: string;
  /** 팀 대형에서 팀원으로 넣은 사람이면 그 팀원 */
  memberId?: string | null;
};
export type CurveBend = { dx: number; dy: number; dx2?: number; dy2?: number };
export type CurveWhich = "prev" | "next";
export type StageMark = {
  id: string;
  x: number;
  y: number;
  shape: string;
  color: string;
  rot?: number;
  size?: number;
};
/** 방향 원: 고른 사람들 · 공통 방향(다르면 null) · 돌리기 (start → move… → end) */
export type FacingRing = {
  ids: string[];
  facing: number | null;
  onRotate: (deg: number | null, phase: "start" | "move" | "end") => void;
};
export type StageSpec = {
  width: number;
  depth: number;
  grid?: number;
  front?: number;
  back?: number;
  left?: number;
  right?: number;
  thrust?: { width: number; depth: number; offset: number } | null;
  marks?: StageMark[];
};

export type XY = { x: number; y: number };
/** 저장 좌표(가로 또는 세로)를 화면 방향으로 */
export type CoordFn = (v: number) => number;
export type Positions = Record<string, Point>;
export type Curves = Record<string, CurveBend>;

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
