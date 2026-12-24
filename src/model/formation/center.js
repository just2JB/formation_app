/* 센터: 대형마다 한 명 */

import { formationTimes } from "./timing.js";

/**
 * 따로 정하지 않았을 때의 센터: 무대 가운데 세로선에 가장 가까운 사람들(0.5m 안) 중 가장 앞(관객 쪽)
 * @returns {string | null}
 */
export function autoCenterId(doc, formation) {
  const mid = doc.stage.width / 2;
  const pts = doc.dancers.map((d) => [d.id, formation.positions[d.id]]).filter(([, p]) => p);
  if (pts.length === 0) return null;
  const nearest = Math.min(...pts.map(([, p]) => Math.abs(p.x - mid)));
  return pts
    .filter(([, p]) => Math.abs(p.x - mid) <= nearest + 0.5)
    .sort((a, b) => b[1].y - a[1].y || Math.abs(a[1].x - mid) - Math.abs(b[1].x - mid))[0][0];
}

/**
 * 그 대형의 센터: 직접 정한 사람(아직 인원에 있으면) → 아니면 자동
 * @returns {string | null}
 */
export function centerIdOf(doc, formation) {
  const set = formation.centerId;
  if (set && doc.dancers.some((d) => d.id === set)) return set;
  return autoCenterId(doc, formation);
}

/** 대형 index 의 센터를 직접 정한다 (null = 자동) */
export function setFormationCenter(doc, index, dancerId) {
  return {
    ...doc,
    formations: doc.formations.map((f, i) => (i === index ? { ...f, centerId: dancerId || null } : f)),
  };
}

/** 센터 시간: 사람마다(byId) 자기가 센터인 대형이 머무는 시간을 더한다. perFormation 은 대형 순서대로 */
export function centerStats(doc) {
  const times = formationTimes(doc);
  /** @type {Record<string, number>} */
  const byId = {};
  let totalMs = 0;
  const perFormation = doc.formations.map((formation, i) => {
    const ms = times[i] ? times[i].end - times[i].start : 0;
    totalMs += ms;
    const id = centerIdOf(doc, formation);
    if (id && ms > 0) byId[id] = (byId[id] ?? 0) + ms;
    return { id, ms, manual: Boolean(formation.centerId && id === formation.centerId), autoId: autoCenterId(doc, formation) };
  });
  return { byId, totalMs, perFormation };
}
