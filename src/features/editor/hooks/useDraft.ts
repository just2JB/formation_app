import { useCallback, useMemo, useRef } from "react";
import { useEvent } from "@/lib/hooks/useEvent";
import type { ChoreoDoc } from "@/model/types";
import type { Edits, Held } from "./useEdits";

/**
 * 끌어서 고치기 한 번. 끄는 동안은 보여만 주고, 놓으면 시작하기 전 문서를 되돌리기 한 칸으로 남긴다.
 * change 는 늘 시작할 때의 문서에서 새로 만든다 (끌수록 쌓이지 않게). begin 을 부르지 않았으면 스스로 시작한다.
 */
export function useDraft(
  { doc, preview, finishPreview, hold }: Edits,
  { freeze = true, hide = true }: Partial<Omit<Held, "before">> = {},
) {
  // 상태가 아니라 ref 에: 상태는 다음 그리기에 바뀌어, 빠르게 떼면 되돌리기 한 칸이 사라진다
  const beforeRef = useRef<ChoreoDoc | null>(null);
  const begin = useEvent(() => {
    beforeRef.current = doc;
    hold({ before: doc, freeze, hide });
    return doc;
  });
  const change = useCallback(
    (make: (before: ChoreoDoc) => ChoreoDoc) => preview(make(beforeRef.current ?? begin())),
    [begin, preview],
  );
  const end = useCallback(() => {
    const before = beforeRef.current;
    beforeRef.current = null;
    if (before) finishPreview(before);
    hold(null);
  }, [finishPreview, hold]);
  return useMemo(() => ({ begin, change, end }), [begin, change, end]);
}
