import { DANCER_RADIUS, curveAnchors, distanceMarks } from "@/model/formationModel";
import { snapFacing } from "@/model/stage3d";
import type { StageFrames } from "@/model/stageFrames";
import type { CurveBend, Curves, Dancer, Point, Positions, StageMark, StageSpec, XY } from "@/model/types";
import { distOf } from "../ui/ownTouches";
import { PAD, PATH_TRIM } from "./geometry";
import type { StageViewState, StageViewStore } from "./stageView";
import type { CurveWhich, DistanceMarks, DistPin, FacingRing, StageShapeResult } from "./types";

/** 평면 무대가 지금 화면에 어떻게 놓였고 무엇이 어디에 있나. 손짓을 풀이할 때 쓴다 */
export type StageLayout = {
  /** 지금 1m 의 화면 px · 확대하지 않았을 때 */
  scale: number;
  baseScale: number;
  offX: number;
  offY: number;
  vbX0: number;
  vbY0: number;
  viewW: number;
  viewH: number;
  sizeW: number;
  sizeH: number;
  flipX: boolean;
  flipped: boolean;
  frames: StageFrames;
  ghost: Positions | null;
  curves: Curves | null;
  nextGhost: Positions | null;
  nextFrom: Positions | null;
  nextCurves: Curves | null;
  stage: StageSpec;
  shape: StageShapeResult;
  editable: boolean;
  multiSelectMode: boolean;
  markMode: boolean;
  selectedIds: string[];
  dancers: Dancer[];
  /** 방향 원의 가운데 · 반지름 */
  ring: { c: XY; radius: number } | null;
  facingRing: FacingRing | null;
  view: StageViewStore;
};

/* ───────── 자리 바꾸기 ───────── */

/** 무대 안 화면 자리(px) → 저장 좌표(m) */
export function toStage(L: StageLayout, at: XY): XY {
  const x = (at.x - L.offX) / L.scale + L.vbX0 - PAD;
  const y = (at.y - L.offY) / L.scale + L.vbY0 - PAD;
  return { x: L.flipX ? L.stage.width - x : x, y: L.flipped ? L.stage.depth - y : y };
}

/** 화면 자리에 있는 그림 속 점. 확대 · 이동해도 그대로인 값이라 붙잡아 두기 좋다 */
export function anchorAt(L: StageLayout, view: StageViewState, at: XY): XY {
  const scale = L.baseScale * view.zoom;
  return {
    x: (at.x - view.x - (L.sizeW - L.viewW * scale) / 2) / scale,
    y: (at.y - view.y - (L.sizeH - L.viewH * scale) / 2) / scale,
  };
}

/** 붙잡은 점(anchor)이 화면의 at 에 오도록 확대한 보기 */
export function viewHolding(L: StageLayout, anchor: XY, at: XY, zoom: number): StageViewState {
  const scale = L.baseScale * zoom;
  return {
    zoom,
    x: at.x - anchor.x * scale - (L.sizeW - L.viewW * scale) / 2,
    y: at.y - anchor.y * scale - (L.sizeH - L.viewH * scale) / 2,
  };
}

/* ───────── 누른 자리에 무엇이 있나 (저장 좌표) ───────── */

/** 방향 원 잡는 곳: 둘레 띠 폭(0.45)의 반 · 손잡이 반지름 */
const RING_BAND_HIT = 0.225;
const RING_KNOB_HIT = 0.3;

/** 가장 가까운 것. 거리가 reach 보다 가까울 때만 */
function nearest<T>(items: Iterable<T>, distance: (item: T) => number, reach: number): { item: T; dist: number } | null {
  let best: { item: T; dist: number } | null = null;
  for (const item of items) {
    const dist = distance(item);
    if (dist < (best?.dist ?? reach)) best = { item, dist };
  }
  return best;
}

/** 손가락으로 누르기 쉽게 점보다 넓게 잡는다 */
export function dancerAt(L: StageLayout, p: XY): { id: string; dist: number } | null {
  const hit = nearest(Object.entries(L.frames.get().positions), ([, q]) => distOf(q, p), DANCER_RADIUS * 2.2);
  return hit && { id: hit.item[0], dist: hit.dist };
}

export function markAt(L: StageLayout, p: XY): StageMark | null {
  return nearest(L.stage.marks ?? [], (m) => distOf(m, p), 0.7)?.item ?? null;
}

/** 거리 눈금 숫자 */
export function distMarkAt(L: StageLayout, p: XY): DistPin {
  const marks = distanceMarks(L.stage) as DistanceMarks;
  const { thrust } = L.shape;
  const frontAt = (x: number) =>
    thrust && x >= thrust.x - 1e-6 && x <= thrust.x + thrust.width + 1e-6 ? L.stage.depth + thrust.depth : L.stage.depth;
  const spots = [
    ...marks.xs.map((m) => ({ pin: { axis: "x" as const, at: m.x }, x: m.x, y: frontAt(m.x) + 0.26 })),
    ...marks.ys.map((m) => ({ pin: { axis: "y" as const, at: m.y }, x: -0.26, y: m.y })),
  ];
  return nearest(spots, (s) => distOf(s, p), 0.42)?.item.pin ?? null;
}

export type CurveHit = {
  which: CurveWhich;
  dancerId: string;
  slot: 0 | 1;
  a: Point;
  b: Point;
  anchor: XY;
  bend: CurveBend | null;
};

function* curveHandles(which: CurveWhich, from: Positions | null, to: Positions | null, curves: Curves | null): Generator<CurveHit> {
  if (!from || !to) return;
  for (const [dancerId, b] of Object.entries(to)) {
    const a = from[dancerId];
    if (!a || !b || distOf(a, b) <= PATH_TRIM * 2) continue;
    const bend = curves?.[dancerId] ?? null;
    const anchors = curveAnchors(a, b, bend) as XY[];
    for (let i = 0; i < anchors.length; i += 1) {
      yield { which, dancerId, slot: i === 1 ? 1 : 0, a, b, anchor: anchors[i], bend };
    }
  }
}

/** 휠 수 있는 길이 하나라도 있나 */
export const hasPath = (from: Positions | null | undefined, to: Positions | null | undefined) => !curveHandles("next", from ?? null, to ?? null, null).next().done;

export type Trails = Pick<StageLayout, "frames" | "ghost" | "curves" | "nextGhost" | "nextFrom" | "nextCurves">;
function handlesOf(L: Trails): CurveHit[] {
  const { positions } = L.frames.get();
  return [...curveHandles("prev", L.ghost, positions, L.curves), ...(L.nextFrom ? [] : curveHandles("next", positions, L.nextGhost, L.nextCurves))];
}

/** 동선을 휘는 점 */
export function curveHandleAt(L: StageLayout, p: XY): { hit: CurveHit; dist: number } | null {
  const found = nearest(handlesOf(L), (h) => distOf(h.anchor, p), 0.45);
  return found && { hit: found.item, dist: found.dist };
}

/** 도우미가 가리킬 휘는 점: 보이는 것 가운데 사람과 가장 떨어진 것 */
export function clearBend(L: Trails, isSeen: (p: XY) => boolean): XY | null {
  const people = Object.values(L.frames.get().positions);
  const gapOf = (p: XY) => Math.min(...people.map((q) => distOf(p, q)));
  const seen = handlesOf(L).map(({ anchor }) => anchor).filter(isSeen);
  return seen.length ? seen.reduce((best, p) => (gapOf(p) > gapOf(best) ? p : best)) : null;
}

/** 방향 원의 손잡이 또는 둘레 띠를 잡았나 */
export function onRing(L: StageLayout, p: XY) {
  if (!L.ring || !L.facingRing) return false;
  const { c, radius } = L.ring;
  const turn = ((L.facingRing.facing ?? 0) * Math.PI) / 180;
  const knob = { x: c.x + Math.sin(turn) * radius, y: c.y + Math.cos(turn) * radius };
  return distOf(p, knob) <= RING_KNOB_HIT || Math.abs(distOf(p, c) - radius) <= RING_BAND_HIT;
}

/** 원 가운데 → 손가락 방향 (0 = 관객 쪽, 45° 단위) */
export const ringAngle = (L: StageLayout, p: XY): number => (L.ring ? snapFacing(p.x - L.ring.c.x, p.y - L.ring.c.y) : 0);

/** 두 꼭짓점이 만드는 네모 안에 있는 사람들 */
export function dancersInside(L: StageLayout, a: XY, b: XY): string[] {
  const { positions } = L.frames.get();
  const between = (v: number, m: number, n: number) => v >= Math.min(m, n) && v <= Math.max(m, n);
  return L.dancers
    .filter(({ id }) => positions[id] && between(positions[id].x, a.x, b.x) && between(positions[id].y, a.y, b.y))
    .map((d) => d.id);
}
