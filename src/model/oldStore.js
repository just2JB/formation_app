import { pickDoc } from "./formationModel.js";

/**
 * "로그인 없이 쓰기" 첫 버전의 저장 방식에서 대형을 가져온다.
 * 그때는 목록(요약)을 한 키에, 대형 문서를 대형마다 다른 키에 두었다.
 */

const parse = (raw) => {
  try {
    return JSON.parse(raw ?? "null");
  } catch {
    return null;
  }
};

/**
 * 아직 가져오지 않은 대형 (한 번 가져온 것은 지웠더라도 다시 가져오지 않는다)
 * @param {string|null} rawIndex 옛 목록
 * @param {string|null} rawDone 이미 가져온 id 목록
 * @returns {{ id: string, updatedAt: string }[]}
 */
export function oldDocsToCopy(rawIndex, rawDone) {
  const index = parse(rawIndex);
  if (!Array.isArray(index)) return [];
  const done = new Set(doneIds(rawDone));
  return index
    .filter((s) => typeof s?._id === "string" && s._id && !done.has(s._id))
    .map((s) => ({
      id: s._id,
      updatedAt: Number.isNaN(Date.parse(s.updatedAt)) ? new Date(0).toISOString() : s.updatedAt,
    }));
}

/** @returns {string[]} */
export function doneIds(rawDone) {
  const done = parse(rawDone);
  return Array.isArray(done) ? done.filter((id) => typeof id === "string") : [];
}

/** 옛 문서를 지금 모양으로. 읽을 수 없으면 null */
export function oldDocToItem({ id, updatedAt }, rawDoc) {
  const doc = parse(rawDoc);
  if (!doc || typeof doc !== "object" || !Array.isArray(doc.formations)) return null;
  return { ...pickDoc(doc), localAudioUri: null, localAudioName: null, _id: id, updatedAt };
}
