import { useCallback, useMemo, useState } from "react";
import { useEditorLayout } from "@/lib/hooks/useEditorLayout";
import { createStageView } from "../stage/stageView";

export type EditorScreenShape = ReturnType<typeof useEditorScreen>;

/** 화면 배치 · 무대 확대 · 무대 전체 보기 */
export function useEditorScreen() {
  const { width, wide, land: landscape } = useEditorLayout();
  // 무대 화면 이동 · 확대 (핀치 · 빈 곳 끌기 · 줌 버튼). 무대와 줌 숫자만 다시 그리는 작은 저장소
  const [stageView] = useState(createStageView);
  const [full, setFull] = useState(false);
  const enterFull = useCallback(() => {
    stageView.reset();
    setFull(true);
  }, [stageView]);
  const exitFull = useCallback(() => {
    stageView.reset();
    setFull(false);
  }, [stageView]);

  return useMemo(
    () => ({
      width,
      /** PC/패드 */
      wide,
      /** 폰 가로 (폭이 넓어도 폰 배치다) */
      landscape,
      /** 폰 세로: 편집 · 재생 모드가 같은 뼈대를 쓴다 */
      tall: !wide && !landscape,
      stageView,
      /** 무대 전체 보기 */
      full,
      enterFull,
      exitFull,
    }),
    [width, wide, landscape, stageView, full, enterFull, exitFull],
  );
}
