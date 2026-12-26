/* 배치: 자리 · 보는 방향 · 몸 높이 (3D 보기)
 * positions[dancerId] 에 facing(도, 0 = 관객 쪽, 90 = 관객이 볼 때 오른쪽) · level(0 서기 · 1 숙이기 · 2 앉기 · 3 눕기)
 * 기본값(0)은 넣지 않는다 */

import { clampToStage } from "./stageShape.js";
import { k } from "../i18n.js";

export const LEVELS = [
  { value: 0, label: k("서기") },
  { value: 1, label: k("숙이기") },
  { value: 2, label: k("앉기") },
  { value: 3, label: k("눕기") },
];

/** 위치에 붙은 방향 · 높이만 */
export function poseOf(p) {
  const pose = {};
  if (p?.facing) pose.facing = p.facing;
  if (p?.level) pose.level = p.level;
  return pose;
}

/** 한 대형에서 여러 명 위치를 한꺼번에 바꾼다. moves: { [dancerId]: {x,y} } */
export function setPositions(doc, formationIndex, moves) {
  const formations = doc.formations.map((formation, i) => {
    if (i !== formationIndex) return formation;
    const positions = { ...formation.positions };
    // 자리만 옮기고 방향 · 높이는 그대로 (넘겨준 값에 있으면 그것으로)
    for (const [id, p] of Object.entries(moves)) {
      positions[id] = { ...poseOf(positions[id]), ...poseOf(p), ...clampToStage(p, doc.stage) };
    }
    return { ...formation, positions };
  });
  return { ...doc, formations };
}

const normAngle = (deg) => ((Math.round(deg) % 360) + 360) % 360;

/** 고른 사람들의 방향 · 높이 바꾸기. patch: { facing?: 도, turn?: 더할 도, level? } */
export function setPose(doc, formationIndex, ids, patch) {
  const formations = doc.formations.map((formation, i) => {
    if (i !== formationIndex) return formation;
    const positions = { ...formation.positions };
    for (const id of ids) {
      const p = positions[id];
      if (!p) continue;
      const next = { ...p };
      const facing = patch.facing != null ? patch.facing : patch.turn != null ? (p.facing || 0) + patch.turn : null;
      if (facing != null) {
        const f = normAngle(facing);
        if (f) next.facing = f;
        else delete next.facing;
      }
      if (patch.level != null) {
        if (patch.level > 0) next.level = Math.min(LEVELS.length - 1, Math.round(patch.level));
        else delete next.level;
      }
      positions[id] = next;
    }
    return { ...formation, positions };
  });
  return { ...doc, formations };
}

/** 고른 사람들의 공통 값 (다르면 null) */
export function sharedPose(positions, ids) {
  const list = ids.map((id) => positions?.[id]).filter(Boolean);
  if (list.length === 0) return { facing: null, level: null };
  const same = (key) => (list.every((p) => (p[key] || 0) === (list[0][key] || 0)) ? list[0][key] || 0 : null);
  return { facing: same("facing"), level: same("level") };
}
