import { sortRecent } from "./choreoShelf.js";

/**
 * 클라우드 대형 목록 (순수 함수): 서버의 답을 기다리지 않고 화면의 목록부터 고칠 때 쓴다.
 *
 * @typedef {import("./choreoShelf.js").ChoreoSummary & { updatedByName?: string, teamId?: string, shareUrl?: string | null }} CloudSummary
 *   shareUrl: 링크로 공유 중이면 그 주소 (내 대형만)
 * @typedef {{ _id: string, name: string, teamColor: string | null, canEdit: boolean }} TeamSummary
 * @typedef {{ personal: CloudSummary[], teams: TeamSummary[], teamDocs: CloudSummary[] }} CloudList
 */

/**
 * 기기에 적어 둔 목록을 읽는다. 쓸 수 없으면 null
 * @param {any} raw
 * @returns {CloudList | null}
 */
export const parseCloudList = (raw) =>
  Array.isArray(raw?.personal) && Array.isArray(raw?.teams) && Array.isArray(raw?.teamDocs) ? raw : null;

/**
 * 내 대형과 팀 대형 모두, 최근 것부터
 * @param {CloudList} list
 */
export const allDocs = (list) => sortRecent([...list.personal, ...list.teamDocs]);

/**
 * @param {CloudList} list
 * @param {string} id
 */
export const findDoc = (list, id) => [...list.personal, ...list.teamDocs].find((doc) => doc._id === id) ?? null;

/**
 * 지운 대형을 뺀다
 * @param {CloudList} list
 * @param {{ has: (id: string) => boolean }} gone
 * @returns {CloudList}
 */
export function withoutDocs(list, gone) {
  const left = (docs) => docs.filter((doc) => !gone.has(doc._id));
  return { ...list, personal: left(list.personal), teamDocs: left(list.teamDocs) };
}

/**
 * 하나를 넣거나 바꾼다. 팀 대형(teamId)은 팀 쪽에
 * @param {CloudList} list
 * @param {CloudSummary} doc
 * @returns {CloudList}
 */
export function withDoc(list, doc) {
  const side = doc.teamId ? "teamDocs" : "personal";
  return { ...list, [side]: sortRecent([doc, ...list[side].filter((one) => one._id !== doc._id)]) };
}

/**
 * 목록에 있으면 고친다
 * @param {CloudList} list
 * @param {string} id
 * @param {Partial<CloudSummary>} part
 * @returns {CloudList}
 */
export function patchDoc(list, id, part) {
  const now = findDoc(list, id);
  return now ? withDoc(list, { ...now, ...part }) : list;
}
