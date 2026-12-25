import { totalDurationMs } from "./formationModel.js";

/**
 * 기기 대형 목록의 규칙 (순수 함수).
 * 대형은 하나씩 따로 저장하고, 목록 화면에 보일 요약만 모은 표를 곁에 둔다.
 * 표는 빨리 열기 위한 것이라, 없거나 어긋나면 저장된 대형을 보고 맞춘다.
 *
 * @typedef {{ x: number, y: number }} Spot
 * @typedef {{ w: number, h: number, extra?: Partial<import("./types").StageSpec>, dots: (Spot & { c: string | null, to?: Spot | null })[] }} Preview
 *   to: 다음 대형에서 설 자리 · extra: 네모 하나로 그릴 수 없는 무대의 나머지 모양 (예전에 저장한 표에는 없다)
 * @typedef {object} ChoreoSummary
 * @property {string} _id
 * @property {string} title
 * @property {number} dancerCount
 * @property {number} formationCount
 * @property {number} [durationMs] 처음부터 끝까지 재생하는 데 걸리는 시간. 클라우드의 옛 서버는 알려 주지 않는다
 * @property {string} updatedAt
 * @property {Preview} preview
 */

const parse = (raw) => {
  try {
    return JSON.parse(raw ?? "null");
  } catch {
    return null;
  }
};

/** 무대 아래 공간(앞 · 뒤 · 좌 · 우) · 돌출 무대 · 1m 가 아닌 격자가 있을 때만 (웹 choreoSummary.js 와 같다) */
function shapeOf(stage) {
  const parts = ["front", "back", "left", "right", "thrust"].filter((part) => stage?.[part]);
  const extra = Object.fromEntries(parts.map((part) => [part, stage[part]]));
  if (stage?.grid && stage.grid !== 1) extra.grid = stage.grid;
  return Object.keys(extra).length ? { extra } : {};
}

/**
 * 첫 대형의 자리와 다음 대형으로 가는 곳
 * @returns {Preview}
 */
export function buildPreview({ stage, dancers, formations }) {
  const [first, next] = formations;
  const colorById = new Map(dancers.map((d) => [d.id, d.color]));
  const dots = Object.entries(first?.positions ?? {}).map(([id, p]) => {
    const to = next?.positions[id];
    return { x: p.x, y: p.y, c: colorById.get(id) ?? null, to: to ? { x: to.x, y: to.y } : null };
  });
  return { w: stage?.width || 10, h: stage?.depth || 8, ...shapeOf(stage), dots };
}

/**
 * 목록 카드에 보일 것만
 * @returns {ChoreoSummary}
 */
export function summarize(item) {
  return {
    _id: item._id,
    title: item.title,
    dancerCount: item.dancers.length,
    formationCount: item.formations.length,
    durationMs: totalDurationMs(item),
    updatedAt: item.updatedAt,
    preview: buildPreview(item),
  };
}

/**
 * 저장해 둔 표. 없거나 깨졌으면 빈 표
 * @param {string | null} raw
 * @returns {ChoreoSummary[]}
 */
export function parseIndex(raw) {
  const index = parse(raw);
  if (!Array.isArray(index)) return [];
  return index.filter((s) => typeof s?._id === "string" && typeof s.title === "string" && Array.isArray(s.preview?.dots));
}

/**
 * 표를 실제로 저장된 대형과 견준다. missing: 표에 없어서 대형을 읽어 요약을 만들 것
 * @param {ChoreoSummary[]} index
 * @param {Set<string>} ids
 */
export function matchIndex(index, ids) {
  const kept = [...new Map(index.filter((s) => ids.has(s._id)).map((s) => [s._id, s])).values()];
  const listed = new Set(kept.map((s) => s._id));
  return { kept, missing: [...ids].filter((id) => !listed.has(id)) };
}

const timeOf = (s) => Date.parse(s.updatedAt) || 0;

/**
 * 최근에 고친 것부터
 * @template {{ updatedAt: string }} T
 * @param {T[]} list
 */
export const sortRecent = (list) => [...list].sort((a, b) => timeOf(b) - timeOf(a));

/**
 * 하나를 넣거나 바꾼다
 * @param {ChoreoSummary[]} list
 * @param {ChoreoSummary} summary
 */
export const putSummary = (list, summary) => sortRecent([summary, ...list.filter((s) => s._id !== summary._id)]);

/**
 * 예전에 한 자리에 모아 적은 대형들. 통째로 읽을 수 없으면 null (지우지 말고 그대로 둔다)
 * @param {string} raw
 * @returns {any[] | null}
 */
export function parseOldShelf(raw) {
  const items = parse(raw);
  if (!Array.isArray(items)) return null;
  return items.filter((item) => typeof item?._id === "string" && Array.isArray(item.dancers) && Array.isArray(item.formations));
}
