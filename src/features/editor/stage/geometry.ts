import { DANCER_RADIUS, cubicPoint } from "@/model/formationModel";
import type { XY } from "@/model/types";

/** 무대 둘레 여백 (m) */
export const PAD = 0.96;
/** 동선 끝이 점 안으로 파고들지 않게 자르는 길이 */
export const PATH_TRIM = DANCER_RADIUS + 0.06;

export const lerpPoint = (a: XY, b: XY, t: number) => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
});

/** 점 색이 밝으면 진한 숫자, 어두우면 흰 숫자 (웹 FormationStage.jsx numberInk 그대로) */
export function numberInk(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex ?? ""));
  if (!m) return "#141414";
  const n = parseInt(m[1], 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.6 ? "rgba(20, 20, 20, 0.88)" : "#ffffff";
}

/** 3차 베지어 blossom f(u, v, w) */
function blossom(
  pts: XY[],
  u: number,
  v: number,
  w: number,
): XY {
  const step = (ps: XY[], t: number) =>
    ps.slice(1).map((p, i) => ({
      x: ps[i].x + (p.x - ps[i].x) * t,
      y: ps[i].y + (p.y - ps[i].y) * t,
    }));
  return step(step(step(pts, u), v), w)[0];
}

/**
 * 화면에 그릴 동선 (3차 베지어). 양 끝은 점 안으로 파고들지 않게 PATH_TRIM 만큼 잘라낸다.
 * start > 0 이면 이미 지나간 앞부분(0~start)을 잘라내어 남은 동선만 그린다.
 */
export function curveGeometry(
  from: XY,
  to: XY,
  controls: [XY, XY],
  start = 0,
): { d: string | null; tail: { x1: number; y1: number; x2: number; y2: number } | null } {
  const [c1, c2] = controls;
  const pts = [from, c1, c2, to];
  let len = 0;
  let prev = from;
  for (let i = 1; i <= 12; i += 1) {
    const p = cubicPoint(from, c1, c2, to, i / 12) as XY;
    len += Math.hypot(p.x - prev.x, p.y - prev.y);
    prev = p;
  }
  if (len <= PATH_TRIM * 2) return { d: null, tail: null };
  const t1 = 1 - PATH_TRIM / len;
  const t0 = Math.max(PATH_TRIM / len, start + (start > 0 ? PATH_TRIM / len : 0));
  if (t0 >= t1) return { d: null, tail: null };
  const p0 = blossom(pts, t0, t0, t0);
  const q1 = blossom(pts, t0, t0, t1);
  const q2 = blossom(pts, t0, t1, t1);
  const p1 = blossom(pts, t1, t1, t1);
  return {
    d: `M${p0.x} ${p0.y} C${q1.x} ${q1.y} ${q2.x} ${q2.y} ${p1.x} ${p1.y}`,
    tail: { x1: q2.x, y1: q2.y, x2: p1.x, y2: p1.y },
  };
}

/** 선 끝(x2,y2)에 붙이는 작은 화살촉 (웹 FormationStage.jsx arrowHead 그대로) */
export function arrowHead(tail: { x1: number; y1: number; x2: number; y2: number }, size = 0.16): string {
  const { x1, y1, x2, y2 } = tail;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / len;
  const uy = (y2 - y1) / len;
  const bx = x2 - ux * size;
  const by = y2 - uy * size;
  const half = size * 0.55;
  return `${x2},${y2} ${bx - uy * half},${by + ux * half} ${bx + uy * half},${by - ux * half}`;
}

/** 무대 좌표 ↔ 화면 좌표 변환기 (flipped: 180° 회전, mirrored: 좌우 반전) */
export function makeCoordMap(width: number, depth: number, flipped: boolean, mirrored: boolean) {
  const flipX = flipped !== mirrored;
  const fx = (x: number) => (flipX ? width - x : x);
  const fy = (y: number) => (flipped ? depth - y : y);
  return { fx, fy, flipX };
}

/** 화면 방향 단위 벡터 (flipped · mirrored 반영, 웹 FormationStage.jsx viewDir 그대로) */
export function viewDirOf(deg: number, flipX: boolean, flipped: boolean) {
  const rad = (deg * Math.PI) / 180;
  return {
    x: Math.sin(rad) * (flipX ? -1 : 1),
    y: Math.cos(rad) * (flipped ? -1 : 1),
  };
}
