/* 대형 넣기 · 복사 · 지우기 · 순서 · 이름 · 메모 */

import { makeId } from "./helpers.js";
import { MAX_FORMATIONS, NAME_MAX, NOTE_MAX } from "./limits.js";
import { t } from "../i18n.js";

export const DEFAULT_HOLD_MS = 4000;
export const DEFAULT_TRANSITION_MS = 2000;

export function createFormation(name = "", positions = {}) {
  return {
    id: makeId("f"),
    name,
    holdMs: DEFAULT_HOLD_MS,
    transitionMs: DEFAULT_TRANSITION_MS,
    positions,
  };
}

export function formationLabel(formation, index) {
  return formation?.name ? formation.name : t("대형 {n}", { n: index + 1 });
}

/** 좁은 타임라인 카드에 적을 이름. 카드에 번호가 따로 있어서, 짓지 않은 이름이 긴 말에서는 비운다 */
export function formationShort(formation, index) {
  return formation?.name ? formation.name : t("대형 {n}#칸", { n: index + 1 });
}

/** index 뒤에 새 대형(positions)을 넣는다 */
export function insertFormation(doc, index, positions, holdMs) {
  if (doc.formations.length >= MAX_FORMATIONS) return doc;
  const formation = { ...createFormation("", positions) };
  if (holdMs != null) formation.holdMs = holdMs;
  const formations = [...doc.formations];
  formations.splice(index + 1, 0, formation);
  return { ...doc, formations };
}

/** index 뒤에 그 대형을 복사해 넣는다 */
export function duplicateFormation(doc, index) {
  if (doc.formations.length >= MAX_FORMATIONS) return doc;
  const source = doc.formations[index];
  const copy = {
    ...createFormation(""),
    holdMs: source.holdMs,
    transitionMs: source.transitionMs,
    positions: { ...source.positions },
  };
  const formations = [...doc.formations];
  formations.splice(index + 1, 0, copy);
  return { ...doc, formations };
}

export function removeFormation(doc, index) {
  if (doc.formations.length <= 1) return doc;
  return { ...doc, formations: doc.formations.filter((_, i) => i !== index) };
}

export function moveFormation(doc, from, to) {
  if (to < 0 || to >= doc.formations.length || from === to) return doc;
  const formations = [...doc.formations];
  const [item] = formations.splice(from, 1);
  formations.splice(to, 0, item);
  return { ...doc, formations };
}

export function renameFormation(doc, index, name) {
  return {
    ...doc,
    formations: doc.formations.map((f, i) =>
      i === index ? { ...f, name: String(name).slice(0, NAME_MAX) } : f,
    ),
  };
}

/** 대형 메모 (한 대형에 하나) */
export function setNote(doc, formationIndex, note) {
  const text = String(note ?? "").slice(0, NOTE_MAX);
  return {
    ...doc,
    formations: doc.formations.map((f, i) => (i === formationIndex ? { ...f, note: text } : f)),
  };
}
