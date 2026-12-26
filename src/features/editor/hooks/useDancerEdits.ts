import { confirmRemove } from "@/lib/dialogs";
import { useEvent } from "@/lib/hooks/useEvent";
import { NAME_MAX, addDancers, removeDancers, updateDancers } from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { ChoreoDoc } from "@/model/types";
import type { Edits } from "./useEdits";
import type { Selection } from "./useSelection";

type Options = { edits: Edits; editMode: boolean; selection: Selection };

export type DancerEdits = ReturnType<typeof useDancerEdits>;

/** 인원 고치기: 더하기 · 빼기 · 이름 · 색 */
export function useDancerEdits({ edits, editMode, selection }: Options) {
  const { doc, commit } = edits;

  const drop = useEvent((ids: string[]) => {
    commit(removeDancers(doc, ids));
    selection.clear();
  });
  const ask = useEvent((ids: string[]) => {
    const names = doc.dancers.filter((d) => ids.includes(d.id)).map((d) => d.name);
    if (names.length === 0) return;
    const n = names.length;
    const question = n === 1 ? t("{name}님을 인원에서 뺄까요?", { name: names[0] }) : t("{n}명을 인원에서 뺄까요?", { n });
    confirmRemove(question, t("모든 대형에서 빠져요."), t("빼기"), () => drop(ids));
  });

  return {
    /** 쉼표나 줄바꿈으로 나눈 이름들. 넣은 사람들을 고른다 */
    addNames: useEvent((text: string) => {
      const names = text
        .split(/[,\n]/)
        .map((name) => name.trim())
        .filter(Boolean);
      const { doc: next, addedIds } = addDancers(
        doc,
        names.map((name) => ({ name })),
      );
      commit(next);
      selection.set(addedIds);
    }),
    addMembers: useEvent((members: { _id: string; username: string }[]) =>
      commit(addDancers(doc, members.map((m) => ({ name: m.username, memberId: m._id }))).doc),
    ),
    /** 바꾼 문서를 돌려준다 */
    rename: useEvent((id: string, name: string): ChoreoDoc => {
      const next = updateDancers(doc, [id], { name: name.slice(0, NAME_MAX) });
      commit(next);
      return next;
    }),
    recolor: useEvent((ids: string[], color: string) => commit(updateDancers(doc, ids, { color }))),
    remove: useEvent((ids: string[]) => {
      // 한 박자 뒤에 묻는다: 댄서 메뉴에서 쓰던 이름이 닫히며 반영된 최신 문서로 이름을 보여 준다
      if (editMode && ids.length > 0) setTimeout(() => ask(ids), 0);
    }),
  };
}
