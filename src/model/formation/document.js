/* 문서 만들기 · 저장한 문서 다듬어 읽기 */

import { cleanBpm } from "./beat.js";
import { DANCER_COLORS, spreadPositions } from "./dancers.js";
import { createFormation } from "./formations.js";
import { makeId } from "./helpers.js";
import { MAX_DANCERS, NAME_MAX } from "./limits.js";
import { DEFAULT_STAGE, normalizeStage } from "./stage.js";
import { t } from "../i18n.js";

/** 새 안무: 넘겨준 사람들을 줄 세운 대형 하나로 시작 */
export function createInitialDoc(title, people = []) {
  const stage = { ...DEFAULT_STAGE };
  const dancers = people.slice(0, MAX_DANCERS).map((person, i) => ({
    id: makeId("d"),
    name: String(person.name || t("인원 {n}#이름", { n: i + 1 })).slice(0, NAME_MAX),
    color: DANCER_COLORS[i % DANCER_COLORS.length],
    memberId: person.memberId ?? null,
  }));
  const spots = spreadPositions(dancers.length, stage);
  const positions = Object.fromEntries(dancers.map((d, i) => [d.id, spots[i]]));
  return { title, stage, dancers, formations: [createFormation("", positions)] };
}

/** 저장·비교에 쓰는 편집 대상만 */
export function pickDoc(choreo) {
  return {
    title: choreo.title,
    audioAssetId: choreo.audioAssetId ?? null,
    bpm: cleanBpm(choreo.bpm),
    beatOffsetMs: Math.max(0, Math.round(Number(choreo.beatOffsetMs) || 0)),
    tempoChanges: Array.isArray(choreo.tempoChanges)
      ? choreo.tempoChanges
          .filter((c) => cleanBpm(c?.bpm) && Number.isFinite(Number(c?.atMs)))
          .map((c) => ({
            atMs: Math.round(Number(c.atMs)),
            bpm: cleanBpm(c.bpm),
            offsetMs: Number.isFinite(Number(c.offsetMs)) ? Math.round(Number(c.offsetMs)) : Math.round(Number(c.atMs)),
          }))
          .sort((a, b) => a.atMs - b.atMs)
      : [],
    stage: normalizeStage({ ...DEFAULT_STAGE, ...(choreo.stage || {}) }),
    dancers: Array.isArray(choreo.dancers) ? choreo.dancers : [],
    formations:
      Array.isArray(choreo.formations) && choreo.formations.length > 0
        ? choreo.formations
        : [createFormation()],
  };
}
