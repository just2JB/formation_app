/* 무대 값 다듬기 · 크기 바꾸기 */

import { GRID_MAX, GRID_MIN } from "./grid.js";
import { clampN, round2 } from "./helpers.js";
import { normalizeMarks } from "./marks.js";
import { clampToStage } from "./stageShape.js";

export const DEFAULT_STAGE = { width: 10, depth: 8 };
export const STAGE_MIN = 2;
export const STAGE_MAX = 40;
/** 무대 아래 공간 · 돌출 무대가 나올 수 있는 최대 (m) */
export const EXTRA_MAX = 10;

/** 0.5 단위로 */
const half = (v) => Math.round(Number(v) * 2) / 2;

/** 저장한 무대 값을 허용 범위 안으로 */
export function normalizeStage(stage = {}) {
  const width = clampN(Number(stage.width) || DEFAULT_STAGE.width, STAGE_MIN, STAGE_MAX);
  const depth = clampN(Number(stage.depth) || DEFAULT_STAGE.depth, STAGE_MIN, STAGE_MAX);
  const side = (v) => clampN(half(v) || 0, 0, EXTRA_MAX);
  const t = stage.thrust;
  const thrust =
    t && Number(t.depth) > 0
      ? {
          width: clampN(half(t.width) || 2, 0.5, width),
          depth: clampN(half(t.depth), 0.5, EXTRA_MAX),
          offset: clampN(half(t.offset) || 0, -width / 2, width / 2),
        }
      : null;
  return {
    width,
    depth,
    front: side(stage.front),
    back: side(stage.back),
    left: side(stage.left),
    right: side(stage.right),
    thrust,
    grid: clampN(round2(Number(stage.grid)) || 1, GRID_MIN, GRID_MAX),
    marks: normalizeMarks(stage.marks, { width, depth, ...stage }),
  };
}

/**
 * 무대 크기 · 모양 변경: 사람 · 마킹은 무대 가운데 기준으로 그대로 두고,
 * 무대 밖으로 나간 것만 안쪽으로
 */
export function resizeStage(doc, stage) {
  const sized = normalizeStage({ ...stage, marks: [] });
  const dx = (sized.width - doc.stage.width) / 2;
  const dy = (sized.depth - doc.stage.depth) / 2;
  const shift = (p) => ({ x: p.x + dx, y: p.y + dy });
  const next = normalizeStage({ ...stage, marks: (doc.stage.marks ?? []).map((m) => ({ ...m, ...shift(m) })) });
  return {
    ...doc,
    stage: next,
    formations: doc.formations.map((formation) => ({
      ...formation,
      positions: Object.fromEntries(
        Object.entries(formation.positions).map(([id, p]) => [id, clampToStage(shift(p), next)]),
      ),
    })),
  };
}
