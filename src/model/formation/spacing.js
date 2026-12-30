/* 간격: 고른 사람들끼리, 프리셋 자리끼리 */

import { setPositions } from "./positions.js";
import { selectionPoints } from "./selection.js";
import { clampToStage, stageShape } from "./stageShape.js";
import { k } from "../i18n.js";

/** 가운데 c 기준으로 이만큼까지 벌려도 모두 무대(바닥 포함) 범위 안에 남는 배율 */
function maxScaleFactor(stage, points, c) {
  const b = stageShape(stage).bounds;
  let f = Infinity;
  for (const p of points) {
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    if (dx > 0) f = Math.min(f, (b.x1 - c.x) / dx);
    if (dx < 0) f = Math.min(f, (b.x0 - c.x) / dx);
    if (dy > 0) f = Math.min(f, (b.y1 - c.y) / dy);
    if (dy < 0) f = Math.min(f, (b.y0 - c.y) / dy);
  }
  return f;
}

/**
 * 고른 사람들의 간격을 가운데를 기준으로 factor 배 한다.
 * 넓힐 때 무대 밖으로 나가게 되면 가능한 만큼만 넓힌다. 너무 모이면 더 줄이지 않는다.
 */
export function scaleSpacing(doc, index, ids, factor) {
  const sel = selectionPoints(doc, index, ids);
  if (!sel || sel.points.length < 2) return doc;
  const { points, c } = sel;
  const spread = Math.max(...points.map(([, p]) => Math.hypot(p.x - c.x, p.y - c.y)));
  if (factor < 1 && spread * factor < 0.15) return doc;
  let f = factor;
  if (f > 1) {
    f = Math.min(f, maxScaleFactor(doc.stage, points.map(([, p]) => p), c));
    if (f <= 1.001) return doc;
  }
  const moves = Object.fromEntries(
    points.map(([id, p]) => [
      id,
      {
        x: Math.round((c.x + (p.x - c.x) * f) * 100) / 100,
        y: Math.round((c.y + (p.y - c.y) * f) * 100) / 100,
      },
    ]),
  );
  return setPositions(doc, index, moves);
}

/**
 * 프리셋 간격 조절: 자리들을 가운데 기준으로 factor 배 (1 = 그대로).
 * 넓힐 때는 무대 범위 안에 남는 만큼만, 자리는 무대 모양 안으로.
 */
export function spreadSpots(spots, factor, stage) {
  if (spots.length < 2 || factor === 1) return spots;
  const c = {
    x: spots.reduce((sum, p) => sum + p.x, 0) / spots.length,
    y: spots.reduce((sum, p) => sum + p.y, 0) / spots.length,
  };
  const f = Math.max(0.05, factor > 1 ? Math.min(factor, maxScaleFactor(stage, spots, c)) : factor);
  return spots.map((p) => clampToStage({ x: c.x + (p.x - c.x) * f, y: c.y + (p.y - c.y) * f }, stage));
}

/* 간격: 같은 줄 옆 사람과의 가로 거리(가운데끼리, m). 발을 어깨 너비로 벌리고 선 사람 기준
 *  (발 가운데 ±0.2m, 발 너비 0.1m)
 *  발안발: 옆 사람 발이 내 발 안쪽까지 · 발발: 발끼리 닿게 · 발옆발: 발 하나 띄워서 · 발옆옆발: 발 둘 띄워서 */
export const SPACING_PRESETS = [
  { label: k("발안발"), value: 0.4 },
  { label: k("발발"), value: 0.5 },
  { label: k("발옆발"), value: 0.6 },
  { label: k("발옆옆발"), value: 0.7 },
];

/** 앞뒤 위치가 이만큼 안쪽이면 같은 줄 */
const ROW_TOLERANCE = 0.3;
/** 좌우 위치가 이만큼 안쪽이면 같은 칸 (앞뒤로 겹쳐 선 사람) */
const COLUMN_TOLERANCE = 0.15;

/** 모두가 두 명 이상인 가로줄에 서 있는지 (발옆발 같은 이름은 이때만 뜻이 있다) */
function inRows(points) {
  if (points.length < 2) return false;
  const ys = points.map((p) => p.y).sort((a, b) => a - b);
  let run = 1;
  for (let i = 1; i <= ys.length; i += 1) {
    if (i < ys.length && ys[i] - ys[i - 1] < ROW_TOLERANCE) run += 1;
    else {
      if (run < 2) return false;
      run = 1;
    }
  }
  return true;
}

/**
 * 좌우 칸: 관객 쪽에서 본 가로 위치. 좌우 위치가 거의 같은 사람(앞뒤로 겹친 사람)은 한 칸.
 * 엇갈린 두 줄이면 앞 · 뒤 사람이 번갈아 한 칸씩. [{ x, items }] 왼쪽부터
 */
function columnsOf(list) {
  const items = [...list].sort((a, b) => a.p.x - b.p.x);
  const cols = [];
  for (const it of items) {
    const last = cols[cols.length - 1];
    if (last && it.p.x - last.items[last.items.length - 1].p.x < COLUMN_TOLERANCE) last.items.push(it);
    else cols.push({ items: [it] });
  }
  for (const c of cols) c.x = c.items.reduce((sum, it) => sum + it.p.x, 0) / c.items.length;
  return cols;
}

/** 옆 칸끼리 가로 간격 목록 (m). 칸이 하나뿐이면 null */
function columnGaps(list) {
  const cols = columnsOf(list);
  return cols.length < 2 ? null : cols.slice(1).map((c, i) => c.x - cols[i].x);
}

const selectionItems = (doc, index, ids) => {
  const sel = selectionPoints(doc, index, ids);
  return sel ? sel.points.map(([id, p]) => ({ id, p })) : null;
};
const spotItems = (spots) => spots.map((p, i) => ({ id: i, p }));
const meanGap = (gaps) => {
  if (!gaps) return null;
  const mean = gaps.reduce((a, d) => a + d, 0) / gaps.length;
  return mean < 0.01 ? null : mean;
};
const lineupOf = (list) => {
  if (!list || !inRows(list.map((it) => it.p))) return null;
  const gaps = columnGaps(list);
  if (!gaps) return null;
  return Math.max(...gaps) <= Math.min(...gaps) * 1.25 ? "even" : "uneven";
};

/** 고른 사람들의 지금 간격: 관객 쪽에서 본 옆 칸끼리 가로 거리 평균 (m). 한 명 이하면 null */
export function selectionSpacing(doc, index, ids) {
  const list = selectionItems(doc, index, ids);
  return list ? meanGap(columnGaps(list)) : null;
}

/**
 * 가로줄로 섰는지: "even" 모두 가로줄에 같은 간격 · "uneven" 가로줄인데 간격이 다름 · null 가로줄이 아님(사선 · 원 등)
 */
export function selectionLineup(doc, index, ids) {
  return lineupOf(selectionItems(doc, index, ids));
}

/** 프리셋 자리(spots)의 가로 간격 평균 (m). 없으면 null */
export function spotsSpacing(spots) {
  return meanGap(columnGaps(spotItems(spots)));
}

/** 프리셋 자리가 가로줄로 같은 간격인지 */
export function spotsSpacingEven(spots) {
  return lineupOf(spotItems(spots)) === "even";
}

/** 프리셋 자리의 가로 간격을 target(m)으로: 가운데 기준 좌우로만 */
export function spaceSpots(spots, target, stage) {
  const now = spotsSpacing(spots);
  if (!now) return spots;
  const f = target / now;
  const cx = spots.reduce((s, p) => s + p.x, 0) / spots.length;
  return spots.map((p) => clampToStage({ x: cx + (p.x - cx) * f, y: p.y }, stage));
}

/** 간격의 기준을 사람 대신 무대 중앙으로 */
export const STAGE_CENTER = "stage-center";

/** 간격 슬라이더가 늘 담는 범위 (m). 눈금은 0.05m */
const SLIDER = { min: 0.3, max: 3 };
const TICKS = 20;

/** 고른 사람들의 왼쪽 끝 · 오른쪽 끝과, 무대의 왼쪽 끝 · 오른쪽 끝 */
function edgesOf(doc, points) {
  const xs = points.map((p) => p.x);
  const { x0, x1 } = stageShape(doc.stage).bounds;
  return { left: Math.min(...xs), right: Math.max(...xs), x0, x1 };
}

/** 무대 밖으로 나간 만큼 다 같이 안으로 옮길 거리. 한 명씩 끝에 붙이면 서로 겹친다 */
const backInside = (left, right, x0, x1) => Math.max(0, x0 - left) || Math.min(0, x1 - right);

/**
 * 간격 슬라이더의 끝과 끝 (m): 모두 무대 안에 설 수 있는 데까지. 지금 간격은 늘 들어 있다.
 * @param {number | null} [gap] 지금 간격을 알고 있으면 (setSpacing 참고)
 * @returns {{ min: number, max: number }}
 */
export function spacingRange(doc, index, ids, gap = null) {
  const now = gap ?? selectionSpacing(doc, index, ids);
  const sel = selectionPoints(doc, index, ids);
  if (!now || !sel) return SLIDER;
  const { left, right, x0, x1 } = edgesOf(doc, sel.points.map(([, p]) => p));
  const widest = Math.floor(((now * (x1 - x0)) / (right - left)) * TICKS + 1e-6) / TICKS;
  const here = Math.round(now * TICKS) / TICKS;
  const min = Math.min(SLIDER.min, here);
  return { min, max: Math.max(Math.min(SLIDER.max, widest), here, min + 1 / TICKS) };
}

/**
 * 가로 간격을 target(m)으로: 좌우로만 늘이거나 줄인다 (앞뒤 위치 그대로).
 * 기준 사람(없으면 고른 사람들의 가운데)은 제자리, 무대 중앙이 기준이면 모두 중앙선에서 멀어지거나 가까워진다.
 * 그대로 두면 무대 밖으로 나가는 사람이 있을 때는 간격을 지키면서 다 같이 안으로 옮긴다
 * @param {string | null} [anchorId] 사람 id 또는 STAGE_CENTER
 * @param {number | null} [gap] 지금 간격을 알고 있으면. 바짝 모인 사람들은 한 칸으로 보여서, 줄여 둔 자리에서 다시 재면 다르게 나온다
 */
export function setSpacing(doc, index, ids, target, anchorId = null, gap = null) {
  const now = gap ?? selectionSpacing(doc, index, ids);
  const sel = selectionPoints(doc, index, ids);
  if (!now || !sel) return doc;
  const { left, right, x0, x1 } = edgesOf(doc, sel.points.map(([, p]) => p));
  const f = Math.min(target / now, (x1 - x0) / (right - left));
  const ax = anchorId === STAGE_CENTER ? doc.stage.width / 2 : (sel.points.find(([id]) => id === anchorId)?.[1].x ?? sel.c.x);
  const spaced = (x) => ax + (x - ax) * f;
  const shift = backInside(spaced(left), spaced(right), x0, x1);
  const moves = {};
  for (const [id, p] of sel.points) moves[id] = { x: spaced(p.x) + shift, y: p.y };
  return setPositions(doc, index, moves);
}

/** 간격 기준으로 쓸 기본 사람: 고른 사람들 가운데에 가장 가까운 사람 */
export function defaultSpacingAnchor(doc, index, ids) {
  const sel = selectionPoints(doc, index, ids);
  if (!sel) return ids[0] ?? null;
  let best = null;
  for (const [id, p] of sel.points) {
    const d = Math.hypot(p.x - sel.c.x, p.y - sel.c.y);
    if (!best || d < best.d) best = { id, d };
  }
  return best?.id ?? null;
}

/**
 * 간격 고르게 (가로): 관객 쪽에서 본 칸 순서는 그대로, 옆 칸끼리 가로 간격을 모두 같게 (지금 평균 간격).
 * 엇갈린 줄이면 앞 · 뒤 사람이 번갈아 같은 간격. 기준 사람은 제자리(없으면 가운데), 앞뒤 위치는 그대로.
 * 무대 중앙이 기준이면 중앙선 양쪽이 대칭이 된다
 */
export function evenSpacing(doc, index, ids, anchorId) {
  const list = selectionItems(doc, index, ids);
  const gap = list ? meanGap(columnGaps(list)) : null;
  if (!gap) return doc;
  const cols = columnsOf(list);
  const a = cols.findIndex((c) => c.items.some((it) => it.id === anchorId));
  const anchor = a >= 0 ? cols[a].items.find((it) => it.id === anchorId) : null;
  const mid = anchorId === STAGE_CENTER ? doc.stage.width / 2 : cols.reduce((sum, c) => sum + c.x, 0) / cols.length;
  const wide = (cols.length - 1) * gap;
  const first = anchor ? anchor.p.x - a * gap : mid - wide / 2;
  const { x0, x1 } = stageShape(doc.stage).bounds;
  const start = first + backInside(first, first + wide, x0, x1);
  const moves = {};
  cols.forEach((c, k) => {
    for (const it of c.items) moves[it.id] = { x: start + k * gap, y: it.p.y };
  });
  return setPositions(doc, index, moves);
}
