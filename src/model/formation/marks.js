/* 무대 마킹 (바닥 테이프)과 무대 위 사물
 * { id, x, y, shape, color } · 좌표는 사람 위치와 같은 무대 좌표
 */

import { clampN, makeId, round2 } from "./helpers.js";
import { stageShape } from "./stageShape.js";
import { k } from "../i18n.js";

export const MARK_MAX = 60;
export const MARK_SHAPES = [
  { value: "t", label: k("T자") },
  { value: "x", label: k("X자") },
  { value: "plus", label: k("+자") },
  { value: "line", label: k("가로선") },
  { value: "dot", label: k("점") },
];
/* 무대 위 사물: 마킹과 같이 놓고 옮기고 돌린다. size 는 배율 (w · d 바닥 크기, h 높이, m 단위)
 * 계단은 높은 쪽이 무대 뒤(그림 위쪽) */
export const MARK_OBJECTS = [
  { value: "cube", label: k("큐브"), w: 0.6, d: 0.6, h: 0.6 },
  { value: "stairs", label: k("계단"), w: 1.2, d: 0.9, h: 0.6, steps: 3 },
  { value: "riser", label: k("단상"), w: 2, d: 1, h: 0.4 },
  { value: "pillar", label: k("기둥"), w: 0.5, d: 0.5, h: 2, round: true },
];
export const MARK_SIZE_MIN = 0.5;
export const MARK_SIZE_MAX = 3;
const OBJECT_BY_SHAPE = new Map(MARK_OBJECTS.map((o) => [o.value, o]));
/** 사물이면 크기 (배율 적용), 마킹이면 null */
export function markObject(mark) {
  const o = OBJECT_BY_SHAPE.get(mark?.shape);
  if (!o) return null;
  const k = mark.size || 1;
  return { ...o, w: o.w * k, d: o.d * k, h: o.h * k };
}
/** 사물 위 그 자리 바닥 높이 (사물 밖이면 0). 계단은 칸마다 */
export function floorHeightAt(marks, x, y) {
  let top = 0;
  for (const m of marks ?? []) {
    const o = markObject(m);
    if (!o) continue;
    const a = -(m.rot || 0) * (Math.PI / 180);
    const dx = x - m.x;
    const dy = y - m.y;
    const lx = dx * Math.cos(a) - dy * Math.sin(a);
    const ly = dx * Math.sin(a) + dy * Math.cos(a);
    if (o.round ? Math.hypot(lx, ly) > o.w / 2 : Math.abs(lx) > o.w / 2 || Math.abs(ly) > o.d / 2) continue;
    let h = o.h;
    if (o.steps) {
      // 앞(ly = d/2)이 첫 칸, 뒤로 갈수록 높아진다
      const i = Math.min(o.steps - 1, Math.floor(((o.d / 2 - ly) / o.d) * o.steps));
      h = (o.h * (i + 1)) / o.steps;
    }
    top = Math.max(top, h);
  }
  return top;
}
export const MARK_COLORS = ["#facc15", "#f5f5f5", "#ef4444", "#3b82f6", "#22c55e", "#ec4899"];
const MARK_SHAPE_SET = new Set([...MARK_SHAPES, ...MARK_OBJECTS].map((s) => s.value));
const HEX_RE = /^#[0-9a-f]{6}$/i;

/** 저장한 마킹 다듬기: 모르는 모양 · 색은 기본값으로, 자리는 무대 범위 안으로 */
export function normalizeMarks(marks, stage) {
  if (!Array.isArray(marks)) return [];
  const b = stageShape(stage).bounds;
  const seen = new Set();
  const out = [];
  for (const m of marks) {
    if (out.length >= MARK_MAX) break;
    const id = String(m?.id ?? "");
    if (!id || seen.has(id)) continue;
    const x = Number(m.x);
    const y = Number(m.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    seen.add(id);
    out.push({
      id,
      x: round2(clampN(x, b.x0, b.x1)),
      y: round2(clampN(y, b.y0, b.y1)),
      shape: MARK_SHAPE_SET.has(m.shape) ? m.shape : "t",
      color: HEX_RE.test(String(m.color ?? "")) ? String(m.color).toLowerCase() : MARK_COLORS[0],
      rot: (((Math.round(Number(m.rot) || 0) % 360) + 360) % 360),
      ...(OBJECT_BY_SHAPE.has(m.shape) && Number(m.size) && Number(m.size) !== 1
        ? { size: round2(clampN(Number(m.size), MARK_SIZE_MIN, MARK_SIZE_MAX)) }
        : {}),
    });
  }
  return out;
}

/** 마킹 목록을 통째로 바꾼다 (자리는 무대 범위 안으로) */
export function setMarks(doc, marks) {
  return { ...doc, stage: { ...doc.stage, marks: normalizeMarks(marks, doc.stage) } };
}

export function addMark(doc, point, shape, color) {
  const marks = doc.stage.marks ?? [];
  if (marks.length >= MARK_MAX) return { doc, id: null };
  const id = makeId("m");
  return { doc: setMarks(doc, [...marks, { id, x: point.x, y: point.y, shape, color }]), id };
}

export function updateMark(doc, id, patch) {
  return setMarks(
    doc,
    (doc.stage.marks ?? []).map((m) => (m.id === id ? { ...m, ...patch } : m)),
  );
}

export function removeMark(doc, id) {
  return setMarks(
    doc,
    (doc.stage.marks ?? []).filter((m) => m.id !== id),
  );
}
