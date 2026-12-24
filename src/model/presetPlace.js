import { assignSpots, centerSpotsOn, sidePositions, spaceSpots, spreadSpots } from "./formationModel.js";

/* 프리셋 창이 쓰는 계산: 고른 배치 찾기 · 무대에 놓은 자리. 배치 목록은 formationModel 의 presetCatalog */

const shapeOf = (key) => String(key ?? "").split(":")[0];

/**
 * 고른 배치(item)와 그것이 든 종류(category).
 * 인원수가 바뀌어 고른 배치가 없어지면 같은 모양의 다른 배치, 그것도 없으면 고른 종류의 첫 배치
 */
export function findPreset(catalog, { itemKey, categoryId }) {
  const items = catalog.flatMap((c) => c.items);
  const fallback = catalog.find((c) => c.id === categoryId) ?? catalog[0];
  const item =
    items.find((i) => i.key === itemKey) ??
    items.find((i) => shapeOf(i.key) === shapeOf(itemKey)) ??
    fallback?.items[0] ??
    null;
  return { item, category: catalog.find((c) => c.items.includes(item)) ?? fallback ?? null };
}

/**
 * 배치를 무대에 놓은 모두의 자리.
 * - base: 앞 대형의 자리 · joined: 배치에 넣을 사람 · rest: 나머지 · centerId: 가운데 앞에 세울 사람
 * - spread: 간격 배율 (1 = 배치 그대로) · gap: 옆 사람과의 가로 간격(m). 정하면 배율 대신 쓴다
 * - only: 고른 사람만 옮기기. 그 사람들이 서 있던 자리의 가운데에 놓고, 나머지는 그대로 둔다 (아니면 무대 양쪽 끝으로)
 */
export function placePreset({ item, stage, base, joined, rest, centerId, spread = 1, gap, only = false }) {
  if (!item) return base;
  let spots = gap ? spaceSpots(item.spots, gap, stage) : spreadSpots(item.spots, spread, stage);
  const stood = only ? joined.map((d) => base[d.id]).filter(Boolean) : [];
  if (stood.length > 0) {
    const mean = (axis) => stood.reduce((sum, p) => sum + p[axis], 0) / stood.length;
    spots = centerSpotsOn(spots, { x: mean("x"), y: mean("y") }, stage);
  }
  return {
    ...base,
    ...(only ? {} : sidePositions(rest, stage, base)),
    ...assignSpots(spots, joined, stage, base, centerId),
  };
}
