import { useMemo, useState } from "react";
import { useEvent } from "@/lib/hooks/useEvent";
import { MARK_COLORS, MARK_MAX, MARK_SHAPES, addMark, removeMark, snapPoint, updateMark } from "@/model/formationModel";
import type { StageMark, StageSpec, XY } from "@/model/types";
import { useDraft } from "./useDraft";
import type { Edits } from "./useEdits";

type Options = {
  edits: Edits;
  editMode: boolean;
  /** 칸에 맞추기 */
  snap: boolean;
  view3d: boolean;
};

export type MarkTool = { shape: string; color: string };
export type Marks = ReturnType<typeof useMarks>;

/** 무대 마킹 · 사물 편집: 빈 곳을 눌러 놓기, 끌어서 옮기기, 눌러서 고르기 */
export function useMarks({ edits, editMode, snap, view3d }: Options) {
  const { doc, commit } = edits;
  const [on, setOn] = useState(false);
  /** 다음에 놓을 것 */
  const [tool, setTool] = useState<MarkTool>({ shape: MARK_SHAPES[0].value, color: MARK_COLORS[0] });
  const [selectedId, select] = useState<string | null>(null);
  const draft = useDraft(edits);

  const active = editMode && on;
  const marks = doc.stage.marks ?? [];
  const selected = active ? (marks.find((m) => m.id === selectedId) ?? null) : null;

  const start = useEvent(() => {
    select(null);
    setOn(true);
  });
  const stop = useEvent(() => {
    select(null);
    setOn(false);
  });
  // 마킹은 평면 무대에서 한다: 3D 로 바꾸면 끝낸다
  if (on && view3d) {
    select(null);
    setOn(false);
  }

  const onGrid = (point: XY, stage: StageSpec): XY => (snap ? snapPoint(point, stage) : point);
  const place = useEvent((point: XY) => commit(addMark(doc, onGrid(point, doc.stage), tool.shape, tool.color).doc));
  /** 편집 중 빈 곳 누르기. 고른 것이 있으면 먼저 고르기만 푼다 (도구를 바꾸다 방금 놓은 것까지 바꾸지 않게) */
  const press = useEvent((point: XY) => {
    if (selected) select(null);
    else place(point);
  });
  const move = useEvent((id: string, point: XY) =>
    draft.change((before) => updateMark(before, id, onGrid(point, before.stage))),
  );

  const edit = (part: Partial<StageMark>) => {
    if (selected) commit(updateMark(doc, selected.id, part));
  };
  // 모양 · 색: 고른 것에 바로 바뀌고, 다음에 놓을 것에도 쓴다
  const changeShape = useEvent((shape: string) => {
    setTool((now) => ({ ...now, shape }));
    edit({ shape });
  });
  const changeColor = useEvent((color: string) => {
    setTool((now) => ({ ...now, color }));
    edit({ color });
  });
  const rotate = useEvent((by: number) => edit({ rot: (selected?.rot || 0) + by }));
  const resize = useEvent((size: number) => edit({ size }));
  const nudge = useEvent((dx: number, dy: number) => {
    if (selected) edit({ x: selected.x + dx, y: selected.y + dy });
  });
  const remove = useEvent(() => {
    if (!selected) return;
    commit(removeMark(doc, selected.id));
    select(null);
  });

  return {
    /** 마킹 편집 중 */
    on: active,
    tool,
    selectedId: selected?.id ?? null,
    /** 고른 것의 모습. 끌어서 자리만 바뀌는 동안은 같은 것을 준다 (마킹 막대가 다시 그려지지 않게) */
    look: useLook(selected),
    count: marks.length,
    full: marks.length >= MARK_MAX,
    start,
    stop,
    select,
    place,
    press,
    move,
    moveEnd: draft.end,
    changeShape,
    changeColor,
    rotate,
    resize,
    nudge,
    remove,
  };
}

function useLook(mark: StageMark | null) {
  const { shape, color, rot, size } = mark ?? {};
  return useMemo(() => (shape && color ? { shape, color, rot, size } : null), [shape, color, rot, size]);
}
