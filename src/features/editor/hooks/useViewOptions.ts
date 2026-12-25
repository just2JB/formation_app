import { useCallback, useMemo, useState } from "react";
import type { EditorMode } from "../types";

type Paths = { ghost: boolean; next: boolean };

export type ViewOptions = ReturnType<typeof useViewOptions>;

/** 무대를 보는 방법: 3D · 관객 방향 · 좌우 반전 · 앞뒤 대형 (앞뒤 대형은 모드마다 따로 기억한다) */
export function useViewOptions(mode: EditorMode) {
  const [view3d, setView3d] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [mirrored, setMirrored] = useState(false);
  const [paths, setPaths] = useState<Record<EditorMode, Paths>>({
    edit: { ghost: false, next: false },
    play: { ghost: false, next: true },
  });
  const { ghost, next } = paths[mode];

  const toggle = useMemo(() => {
    const togglePath = (key: keyof Paths) =>
      setPaths((all) => ({ ...all, [mode]: { ...all[mode], [key]: !all[mode][key] } }));
    return {
      view3d: () => setView3d((on) => !on),
      flipped: () => setFlipped((on) => !on),
      mirrored: () => setMirrored((on) => !on),
      ghost: () => togglePath("ghost"),
      next: () => togglePath("next"),
    };
  }, [mode]);
  const flatten = useCallback(() => setView3d(false), []);

  return useMemo(
    () => ({
      view3d,
      /** 춤추는 쪽에서 보기 */
      flipped,
      /** 연습실 거울 (재생 모드에서만) */
      mirrored,
      /** 이전 대형 자리 */
      ghost,
      /** 다음 대형 자리 */
      next,
      toggle,
      /** 평면 무대로 */
      flatten,
    }),
    [view3d, flipped, mirrored, ghost, next, toggle, flatten],
  );
}
