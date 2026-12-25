import { useMemo, useState } from "react";
import { useEvent } from "@/lib/hooks/useEvent";
import type { ChoreoDoc } from "@/model/types";
import useEditorHistory from "./useEditorHistory";

/** 끌어서 고치는 동안 화면이 붙잡아 두는 것 */
export type Held = {
  /** 끌기 전 문서 */
  before: ChoreoDoc;
  /** 타임라인 카드는 끌기 전 모습 그대로 (끄는 프레임마다 다시 그리지 않게) */
  freeze: boolean;
  /** 떠 있는 고른 사람 막대 · 메모를 숨긴다 (옮길 자리를 가리지 않게) */
  hide: boolean;
};

export type Edits = ReturnType<typeof useEdits>;

/** 편집하는 문서와 되돌리기 기록. 보기 전용이면 어디서 부르든 문서를 바꾸지 않는다 */
export function useEdits(opened: ChoreoDoc, canEdit: boolean) {
  const history = useEditorHistory(opened);
  const [held, hold] = useState<Held | null>(null);
  const commit = useEvent((next: ChoreoDoc) => {
    if (canEdit) history.commit(next);
  });
  const preview = useEvent((next: ChoreoDoc) => {
    if (canEdit) history.preview(next);
  });
  const finishPreview = useEvent((before: ChoreoDoc) => {
    if (canEdit) history.finishPreview(before);
  });

  return useMemo(() => {
    const doc = history.doc as ChoreoDoc;
    return {
      ...history,
      doc,
      commit,
      preview,
      finishPreview,
      held,
      hold,
      /** 타임라인 · 고른 사람 막대에 보일 문서 */
      shown: held?.freeze ? held.before : doc,
    };
  }, [history, commit, preview, finishPreview, held]);
}
