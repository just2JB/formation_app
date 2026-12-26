import { confirmRemove, tell } from "@/lib/dialogs";
import { useEvent } from "@/lib/hooks/useEvent";
import {
  MAX_FORMATIONS,
  duplicateFormation,
  formationLabel,
  insertFormation,
  moveFormation,
  removeFormation,
  renameFormation,
  setFormationTiming,
} from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { ChoreoDoc, Positions } from "@/model/types";
import type { CardAction } from "../timeline/FormationCardMenu";
import { useDraft } from "./useDraft";
import type { Edits } from "./useEdits";
import type { StageNow } from "./useStageNow";

type Options = {
  edits: Edits;
  goTo: StageNow["goTo"];
  /** 카드 메뉴 "길이 정하기": 초를 적는 창을 연다 */
  askHold: (index: number) => void;
};

export type FormationEdits = ReturnType<typeof useFormationEdits>;

/** 타임라인의 대형 카드 고치기: 더하기 · 빼기 · 순서 · 길이 · 이름 */
export function useFormationEdits({ edits, goTo, askHold }: Options) {
  const { doc, commit } = edits;
  const { formations } = doc;
  // 카드 폭은 끄는 대로 따라 바뀐다
  const holding = useDraft(edits, { freeze: false });

  /** 바꾼 문서를 남기고 그 대형으로 간다 */
  const put = (next: ChoreoDoc, index: number) => {
    commit(next);
    goTo(index, next);
  };
  /** 더 넣을 수 없으면 문서가 그대로 온다 */
  const add = (next: ChoreoDoc, from: ChoreoDoc, index: number) =>
    next === from ? tell(t("대형을 더 넣을 수 없어요")) : put(next, index);

  /** 묻는 사이 문서가 바뀌었을 수 있어, 지금 문서에서 찾아 지운다 */
  const drop = useEvent((id: string) => {
    const index = formations.findIndex((f) => f.id === id);
    if (index >= 0 && formations.length > 1) put(removeFormation(doc, index), index - 1);
  });
  const askRemove = (from: ChoreoDoc, index: number) => {
    if (from.formations.length <= 1) return;
    const target = from.formations[index];
    confirmRemove(t("{label} 삭제", { label: formationLabel(target, index) }), "", t("삭제"), () => drop(target.id));
  };

  return {
    full: formations.length >= MAX_FORMATIONS,
    reorder: useEvent((from: number, to: number) => {
      if (from !== to) put(moveFormation(doc, from, to), to);
    }),
    duplicate: useEvent((index: number) => add(duplicateFormation(doc, index), doc, index + 1)),
    /** 맨 뒤에 새 대형으로 */
    append: useEvent((positions: Positions) => {
      const last = formations.length - 1;
      add(insertFormation(doc, last, positions, formations[last].holdMs), doc, last + 1);
    }),
    /** 카드 메뉴에서 고른 일. 고치던 이름은 그 일과 한 번에 반영한다 (따로 하면 복사가 옛 이름을 쓴다) */
    onCard: useEvent((index: number, action: CardAction | null, name: string | null) => {
      if (!formations[index]) return;
      const named: ChoreoDoc = name == null ? doc : renameFormation(doc, index, name);
      if (action === "copy") return add(duplicateFormation(named, index), named, index + 1);
      if (action === "prev") return put(moveFormation(named, index, index - 1), index - 1);
      if (action === "next") return put(moveFormation(named, index, index + 1), index + 1);
      if (named !== doc) commit(named);
      if (action === "hold") askHold(index);
      if (action === "delete") askRemove(named, index);
    }),
    /** 길이 (초) */
    setHold: useEvent((index: number, sec: number) => commit(setFormationTiming(doc, index, { holdMs: sec * 1000 }))),
    startHold: holding.begin,
    changeHold: useEvent((index: number, holdMs: number) =>
      holding.change((before) => setFormationTiming(before, index, { holdMs })),
    ),
    endHold: holding.end,
  };
}
