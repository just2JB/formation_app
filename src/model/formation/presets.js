/* 프리셋 대형: 칸 단위 모양을 무대에 맞춰 줄이거나(최대 PRESET_GAP m) 가운데에 놓고, 사람을 자리에 앉힌다 */

import { t } from "../i18n.js";
import { PRESET_CATEGORIES } from "./presetShapes.js";
import { clampToStage } from "./stageShape.js";

/** 옆 사람과 이 간격보다 넓게는 벌리지 않는다 (m) */
const PRESET_GAP = 1.2;
/** 무대 가장자리 여백 (m) */
const PRESET_MARGIN = 0.5;

/** 양쪽 끝에 빠진 사람을 세울 때, 프리셋은 이만큼 안쪽에만 놓는다 (m) */
export const SIDE_LANE = 1.2;

/** 칸 단위 모양을 무대 가운데에, 무대에 들어가게 놓는다. padX: 좌우 여백 */
function fitToStage(shape, stage, padX = PRESET_MARGIN) {
  if (shape.length === 0) return [];
  const xs = shape.map((p) => p.x);
  const ys = shape.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const room = { w: Math.max(0.5, stage.width - padX * 2), h: Math.max(0.5, stage.depth - PRESET_MARGIN * 2) };
  const scale = Math.min(PRESET_GAP, maxX > minX ? room.w / (maxX - minX) : PRESET_GAP, maxY > minY ? room.h / (maxY - minY) : PRESET_GAP);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return shape.map((p) =>
    clampToStage(
      {
        x: Math.round((stage.width / 2 + (p.x - cx) * scale) * 100) / 100,
        y: Math.round((stage.depth / 2 + (p.y - cy) * scale) * 100) / 100,
      },
      stage,
    ),
  );
}

/**
 * n 명에게 맞는 프리셋을 카테고리별로: [{ id, label, items: [{ key, presetLabel, label, spots(m) }] }]
 * withSides: 양쪽 끝에 빠진 사람이 서면 프리셋은 그 안쪽에만 놓는다
 */
export function presetCatalog(n, stage, { withSides = false } = {}) {
  const padX = withSides ? Math.min(SIDE_LANE + PRESET_MARGIN, stage.width / 3) : PRESET_MARGIN;
  if (n <= 0) return [];
  return PRESET_CATEGORIES.map((category) => ({
    id: category.id,
    label: t(category.label),
    items: category.presets.flatMap((preset) =>
      preset.variants(n).map((variant) => ({
        key: `${preset.id}:${variant.key}`,
        presetLabel: t(preset.label),
        label: variant.label,
        spots: fitToStage(variant.spots, stage, padX),
      })),
    ),
  })).filter((category) => category.items.length > 0);
}

/** 프리셋 자리들을 center 로 옮긴다 (고른 사람들 자리 가운데에 놓을 때). 무대 밖은 안으로 */
export function centerSpotsOn(spots, center, stage) {
  if (spots.length === 0 || !center) return spots;
  const c = {
    x: spots.reduce((sum, p) => sum + p.x, 0) / spots.length,
    y: spots.reduce((sum, p) => sum + p.y, 0) / spots.length,
  };
  return spots.map((p) => clampToStage({ x: p.x + center.x - c.x, y: p.y + center.y - c.y }, stage));
}

/**
 * 프리셋에서 빠진 사람을 무대 양쪽 끝에 세운다.
 * 원래 왼쪽에 있던 사람부터 왼쪽 끝, 나머지는 오른쪽 끝 (각 줄은 원래 앞뒤 순서대로).
 */
export function sidePositions(dancers, stage, reference = {}) {
  if (dancers.length === 0) return {};
  const people = dancers
    .map((d, i) => ({ id: d.id, p: reference[d.id] ?? { x: i, y: 0 } }))
    .sort((a, b) => a.p.x - b.p.x || a.p.y - b.p.y);
  const leftCount = Math.ceil(people.length / 2);
  const edge = Math.min(0.5, stage.width / 6);
  const groups = [
    { list: people.slice(0, leftCount), x: edge },
    { list: people.slice(leftCount), x: stage.width - edge },
  ];
  const result = {};
  for (const { list, x } of groups) {
    const ordered = [...list].sort((a, b) => a.p.y - b.p.y);
    const k = ordered.length;
    const step = k > 1 ? Math.min(1, (stage.depth - 1) / (k - 1)) : 0;
    const top = stage.depth / 2 - (step * (k - 1)) / 2;
    ordered.forEach((person, i) => {
      result[person.id] = clampToStage(
        { x: Math.round(x * 100) / 100, y: Math.round((top + step * i) * 100) / 100 },
        stage,
      );
    });
  }
  return result;
}

/** 센터 자리: 가운데에 가깝고, 같으면 앞쪽 */
function centerSeatIndex(spots, stage) {
  const maxY = Math.max(...spots.map((p) => p.y));
  let best = 0;
  let bestScore = Infinity;
  spots.forEach((p, i) => {
    const score = Math.abs(p.x - stage.width / 2) + (maxY - p.y) * 0.6;
    if (score < bestScore - 1e-6) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

/**
 * 자리(spots)에 사람을 앉힌다.
 * - centerId 가 있으면 그 사람을 센터 자리(가운데·앞)에
 * - 나머지는 동선이 덜 엉키게, 기준 대형에서 왼쪽에 있던 사람을 왼쪽 자리에 (같으면 뒤→앞)
 */
export function assignSpots(spots, dancers, stage, reference = {}, centerId = null) {
  const seats = [...spots];
  const result = {};
  let people = dancers.map((d, i) => ({ id: d.id, p: reference[d.id] ?? { x: i, y: 0 } }));
  if (centerId && people.some((person) => person.id === centerId) && seats.length > 0) {
    const [seat] = seats.splice(centerSeatIndex(seats, stage), 1);
    result[centerId] = seat;
    people = people.filter((person) => person.id !== centerId);
  }
  const order = (a, b) => a.x - b.x || a.y - b.y;
  people.sort((a, b) => order(a.p, b.p));
  seats.sort(order);
  people.forEach((person, i) => {
    if (seats[i]) result[person.id] = seats[i];
  });
  return result;
}
