import { useMemo, useState } from "react";
import { useEvent } from "@/lib/hooks/useEvent";
import { scaleSpacing, setCurve, setPositions, splitCurve } from "@/model/formationModel";
import { dragDancers, nudgeDancers } from "@/model/moveDancers";
import type { ChoreoDoc, CurveBend, Positions } from "@/model/types";
import type { CurveWhich } from "../stage/types";
import { useDraft } from "./useDraft";
import type { Edits } from "./useEdits";
import type { Selection } from "./useSelection";
import type { StageNow } from "./useStageNow";

type Options = {
  edits: Edits;
  now: StageNow;
  selection: Selection;
  /** 칸에 맞추기 */
  snap: boolean;
  /** 무대를 고칠 수 있는 때 */
  editable: boolean;
};

export type DancerMoves = ReturnType<typeof useDancerMoves>;

/** 고른 사람들의 자리 고치기: 끌기 · 동선 휘기 · 간격과 회전 · 위치 복사 붙여넣기 · 화살표 */
export function useDancerMoves({ edits, now, selection, snap, editable }: Options) {
  const { doc, commit } = edits;
  const index = now.editIndex;
  const { ids } = selection;
  const draft = useDraft(edits);
  const sliding = useDraft(edits, { hide: false });
  /** 복사한 자리 */
  const [clipboard, setClipboard] = useState<Positions | null>(null);

  const drag = useEvent((by: { dx: number; dy: number }, grabbedId: string, moved: string[]) =>
    draft.change((before) => dragDancers(before, index, moved, { ...by, grabbedId, snap })),
  );
  // 동선은 도착하는 대형에 담겨 있다. prev: 앞 대형 → 지금 · next: 지금 → 다음 대형
  const arrivalOf = (which: CurveWhich) => (which === "next" ? index + 1 : index);
  const bend = useEvent((which: CurveWhich, id: string, curve: CurveBend) =>
    draft.change((before) => setCurve(before, arrivalOf(which), id, curve)),
  );
  /** 꾹 누르기: 점 1개(또는 직선)는 점 2개로 나누고, 점 2개는 곧게 편다 */
  const reshape = useEvent((which: CurveWhich, id: string, isTwoPoint: boolean) => {
    const at = arrivalOf(which);
    commit(isTwoPoint ? setCurve(doc, at, id, null) : splitCurve(doc, at, id));
  });

  const copy = useEvent(() => {
    const { positions } = doc.formations[index];
    const copied = Object.fromEntries(ids.filter((id) => positions[id]).map((id) => [id, { ...positions[id] }]));
    if (Object.keys(copied).length > 0) setClipboard(copied);
  });
  /** 복사한 사람들을 이 대형에서도 같은 자리에. 그 사이 인원에서 빠진 사람은 빼고, 옮긴 사람들을 고른다 */
  const paste = useEvent(() => {
    if (!clipboard) return;
    const alive = doc.dancers.filter((d) => clipboard[d.id]).map((d) => d.id);
    if (alive.length === 0) return;
    now.animateNext();
    commit(setPositions(doc, index, Object.fromEntries(alive.map((id) => [id, clipboard[id]]))));
    selection.set(alive);
  });
  /** 프리셋에서 고른 자리로 */
  const arrange = useEvent((positions: Positions) => {
    now.animateNext();
    commit(setPositions(doc, index, positions));
  });
  /** 간격 · 회전 슬라이더 (next: 옮긴 문서) */
  const slide = useEvent((next: ChoreoDoc) => sliding.change(() => next));
  /** 간격 좁히기 · 넓히기 */
  const changeSpacing = useEvent((factor: number) => {
    if (editable && ids.length >= 2) commit(scaleSpacing(doc, index, ids, factor));
  });
  const nudge = useEvent((dx: number, dy: number) => commit(nudgeDancers(doc, index, ids, dx, dy)));

  const canPaste = clipboard != null;
  return useMemo(
    () => ({
      drag,
      bend,
      reshape,
      dragEnd: draft.end,
      copy,
      paste,
      canPaste,
      arrange,
      slide,
      slideEnd: sliding.end,
      changeSpacing,
      nudge,
    }),
    [drag, bend, reshape, draft.end, copy, paste, canPaste, arrange, slide, sliding.end, changeSpacing, nudge],
  );
}
