import type { ComponentRef, RefObject } from "react";
import type { ScrollView, View } from "react-native";

export type StageMouse = {
  /** 빈 바탕 옮기기 (휠, px) */
  panBy: (dx: number, dy: number) => void;
  /** 그 자리의 무대 점을 두고 배율 바꾸기 (Ctrl+휠 · 트랙패드 핀치. 무대 칸 기준 px) */
  zoomAt: (factor: number, x: number, y: number) => void;
  /** 오른쪽 버튼 (무대 칸 기준 px · 화면 기준 px) */
  context: (x: number, y: number, pageX: number, pageY: number) => void;
};

export type TimelineWheel = { zoomBy: (factor: number) => void; scrollTo: (x: number) => void };

export type ShortcutContext = {
  doc: { dancers: { id: string }[]; stage: { marks?: { id: string; x: number; y: number }[] } };
  editMode: boolean;
  /** 고른 사람을 옮길 수 있다 (웹 stageEditable) */
  stageEditable: boolean;
  selected: string[];
  hasClipboard: boolean;
  flipped: boolean;
  markMode: boolean;
  selectedMarkId: string | null;
  focusMode: boolean;
  currentIndex: number;
  moving: boolean;
  select: (ids: string[]) => void;
  selectMark: (id: string | null) => void;
  stopMarking: () => void;
  exitFocus: () => void;
  togglePlay: () => void;
  rewind: () => void;
  undo: () => void;
  redo: () => void;
  copy: () => void;
  paste: () => void;
  removeSelected: (ids: string[]) => void;
  changeSpacing: (factor: number) => void;
  nudge: (dx: number, dy: number) => void;
  nudgeMark: (dx: number, dy: number) => void;
  removeMark: () => void;
  selectFormation: (index: number) => void;
};

/** 웹 빌드에서만: 무대 휠 · 트랙패드 · 오른쪽 버튼 */
export function useStageMouse(_ref: RefObject<ComponentRef<typeof View> | null>, _on: StageMouse): void {}

/** 웹 빌드에서만: 타임라인 세로 휠 → 가로, Ctrl+휠 → 확대 · 축소 */
export function useTimelineWheel(_ref: RefObject<ComponentRef<typeof ScrollView> | null>, _on: TimelineWheel): void {}

/** 웹 빌드에서만: 편집기 단축키. ctx 는 그릴 때마다 최신 값으로 바꿔 둔다 */
export function useEditorShortcuts(_ctx: RefObject<ShortcutContext | null>): void {}
