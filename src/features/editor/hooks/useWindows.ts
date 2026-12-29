import { useCallback, useMemo, useRef, useState } from "react";
import { useEvent } from "@/lib/hooks/useEvent";
import type { XY } from "@/model/types";
import type { PlaybackTab } from "../beat/PlaybackBeatModal";
import type { QuickAnchor, QuickKind } from "../playback/QuickButtons";

/** 글자를 적는 창 */
export type Prompt =
  | { kind: "title" }
  /** 대형 이름. id: 연 대형 (재생이 다음 대형으로 넘어가도 그 대형의 것을 바꾼다) */
  | { kind: "name"; id: string }
  | { kind: "hold"; index: number }
  | { kind: "addDancer" };

/** 열 수 있는 창과, 열 때 정하는 것 (누른 자리 등) */
type Opened = {
  prompt: Prompt;
  /** 대형 추가 메뉴 */
  add: QuickAnchor;
  /** 빈 무대 오른쪽 버튼 메뉴 (웹 빌드에서만) */
  stageMenu: XY & { point: XY };
  /** 프리셋: 맨 뒤에 새 대형으로, 또는 고른 사람들만 */
  preset: "new" | "selection";
  dancers: true;
  stage: true;
  /** 메모: 연 대형의 id (재생이 다음 대형으로 넘어가도 연 대형의 것을 쓴다) */
  note: string;
  backups: true;
  /** 내보내기: 넓은 화면에서 창이 뜰 높이 (머리글 아래) */
  share: number;
  /** 카드 꾹 누르기 메뉴 */
  card: XY & { index: number };
  /** 재생 · 박자 창: 처음 보일 탭 */
  playback: PlaybackTab;
  /** 시작 카운트 작은 창 */
  count: QuickAnchor;
  /** 재생 줄 말풍선: 배속 · 구간 반복 · 볼륨 */
  quick: { kind: QuickKind; anchor: QuickAnchor };
  /** 댄서 꾹 누르기 메뉴 */
  dancerMenu: XY & { ids: string[] };
  /** 영상을 고를 곳 메뉴 */
  videoSource: XY;
};
type Name = keyof Opened;

export type Windows = ReturnType<typeof useWindows>;

/** 편집기에서 여는 창 · 메뉴 */
export function useWindows() {
  const [shown, setShown] = useState<Partial<Opened>>({});
  const open = useCallback(
    <K extends Name>(name: K, ...at: Opened[K] extends true ? [] : [Opened[K]]) =>
      setShown((all) => ({ ...all, [name]: at[0] ?? true })),
    [],
  );
  const close = useCallback(
    (...names: Name[]) =>
      setShown((all) => {
        if (names.every((name) => all[name] == null)) return all;
        const rest = { ...all };
        for (const name of names) delete rest[name];
        return rest;
      }),
    [],
  );

  // 화면 어디든 누르기 시작하면 댄서 메뉴와 말풍선을 닫는다 (누름은 그대로 아래로 간다).
  // 어느 말풍선이 열려 있었는지 적어 두어, 그 버튼을 다시 누른 것이면 다시 열지 않는다
  const pressedOverRef = useRef<QuickKind | null>(null);
  const dismiss = useEvent(() => {
    pressedOverRef.current = shown.quick?.kind ?? null;
    close("dancerMenu", "quick");
  });
  const openQuick = useCallback(
    (kind: QuickKind, anchor: QuickAnchor) => {
      const again = pressedOverRef.current === kind;
      pressedOverRef.current = null;
      if (!again) open("quick", { kind, anchor });
    },
    [open],
  );

  return useMemo(() => ({ shown, open, close, dismiss, openQuick }), [shown, open, close, dismiss, openQuick]);
}
