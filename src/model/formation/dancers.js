/* 인원: 색 · 빈 자리 · 넣고 빼기 */

import { SNAP_STEP } from "./grid.js";
import { makeId } from "./helpers.js";
import { MAX_DANCERS, NAME_MAX } from "./limits.js";
import { clampToStage } from "./stageShape.js";
import { t } from "../i18n.js";

/** 댄서 점 반지름 (m) */
export const DANCER_RADIUS = 0.3;

export const DANCER_COLORS = [
  "#ff655c",
  "#ffa94d",
  "#ffd43b",
  "#8ce99a",
  "#38d9a9",
  "#66d9e8",
  "#74c0fc",
  "#9775fa",
  "#e599f7",
  "#f8f9fa",
];

export function nextDancerColor(dancers) {
  return DANCER_COLORS[dancers.length % DANCER_COLORS.length];
}

/** n 명을 무대 가운데에 줄 맞춰 세운 좌표 (한 줄 최대 6명, 1.5m 간격) */
export function spreadPositions(count, stage) {
  const perRow = Math.min(6, Math.max(1, count));
  const rows = Math.ceil(count / perRow);
  const gapX = Math.min(1.5, stage.width / (perRow + 1));
  const gapY = Math.min(1.5, stage.depth / (rows + 1));
  const result = [];
  for (let i = 0; i < count; i += 1) {
    const row = Math.floor(i / perRow);
    const inRow = row === rows - 1 ? count - row * perRow : perRow;
    const col = i % perRow;
    const x = stage.width / 2 + (col - (inRow - 1) / 2) * gapX;
    const y = stage.depth / 2 + (row - (rows - 1) / 2) * gapY;
    result.push(clampToStage({ x, y }, stage));
  }
  return result;
}

/** 이미 선 사람들과 겹치지 않는 빈 자리 (가운데에서 가까운 순으로 찾음) */
export function findFreeSpot(occupied, stage, minGap = 0.9) {
  const margin = Math.min(1, stage.width / 4, stage.depth / 4);
  const candidates = [];
  for (let x = margin; x <= stage.width - margin + 1e-6; x += SNAP_STEP) {
    for (let y = margin; y <= stage.depth - margin + 1e-6; y += SNAP_STEP) {
      candidates.push({ x, y });
    }
  }
  const cx = stage.width / 2;
  const cy = stage.depth / 2;
  candidates.sort((a, b) => Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
  const free = candidates.find((c) =>
    occupied.every((o) => Math.hypot(o.x - c.x, o.y - c.y) >= minGap),
  );
  return clampToStage(free ?? { x: cx, y: cy }, stage);
}

/**
 * 인원 추가. 모든 대형에 빈 자리를 찾아 넣는다.
 * @param {{ name: string, memberId?: string|null }[]} people
 * @returns {{ doc, addedIds: string[] }}
 */
export function addDancers(doc, people) {
  const room = MAX_DANCERS - doc.dancers.length;
  const list = people.slice(0, Math.max(0, room));
  if (list.length === 0) return { doc, addedIds: [] };
  const dancers = [...doc.dancers];
  const added = [];
  for (const person of list) {
    const dancer = {
      id: makeId("d"),
      name: String(person.name || t("이름 없음")).slice(0, NAME_MAX),
      color: nextDancerColor(dancers),
      memberId: person.memberId ?? null,
    };
    dancers.push(dancer);
    added.push(dancer);
  }
  const formations = doc.formations.map((formation) => {
    const positions = { ...formation.positions };
    for (const dancer of added) {
      positions[dancer.id] = findFreeSpot(Object.values(positions), doc.stage);
    }
    return { ...formation, positions };
  });
  return { doc: { ...doc, dancers, formations }, addedIds: added.map((d) => d.id) };
}

export function removeDancers(doc, ids) {
  const drop = new Set(ids);
  if (drop.size === 0) return doc;
  return {
    ...doc,
    dancers: doc.dancers.filter((d) => !drop.has(d.id)),
    formations: doc.formations.map((formation) => {
      const positions = {};
      for (const [id, p] of Object.entries(formation.positions)) {
        if (!drop.has(id)) positions[id] = p;
      }
      if (!formation.curves) return { ...formation, positions };
      const curves = {};
      for (const [id, c] of Object.entries(formation.curves)) {
        if (!drop.has(id)) curves[id] = c;
      }
      return { ...formation, positions, curves };
    }),
  };
}

export function updateDancers(doc, ids, patch) {
  const target = new Set(ids);
  return {
    ...doc,
    dancers: doc.dancers.map((d) => (target.has(d.id) ? { ...d, ...patch } : d)),
  };
}
