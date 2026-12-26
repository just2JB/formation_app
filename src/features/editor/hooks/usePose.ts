import { useMemo, useState } from "react";
import { useEvent } from "@/lib/hooks/useEvent";
import { setPose, sharedPose } from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { FacingRing } from "../stage/types";
import { useDraft } from "./useDraft";
import type { Edits } from "./useEdits";
import type { Selection } from "./useSelection";

const keyOf = (ids: string[]) => [...ids].sort().join(",");

type Options = {
  edits: Edits;
  /** 고치는 대형 */
  index: number;
  selection: Selection;
  view3d: boolean;
  /** 자세를 고칠 수 있는 때 */
  ready: boolean;
};

export type Pose = ReturnType<typeof usePose>;

/**
 * 3D 설정: 고른 사람들 둘레 원을 돌려 방향(45° 단위), 작은 창에서 몸 높이.
 * 3D 보기에서는 고르기만 하면 뜨고, 평면 무대에서는 댄서 메뉴의 "3D 설정"으로 연다 (고른 사람이 바뀌면 닫힌다).
 */
export function usePose({ edits, index, selection, view3d, ready }: Options) {
  const { doc, commit } = edits;
  const { ids } = selection;
  const draft = useDraft(edits, { hide: false });
  /** 평면 무대에서 연 사람들 */
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const on = ready && ids.length > 0 && (view3d || openedFor === keyOf(ids));
  const { facing, level } = sharedPose(doc.formations[index].positions, ids) as {
    facing: number | null;
    level: number | null;
  };

  const rotate = useEvent<Parameters<FacingRing["onRotate"]>, void>((deg, phase) => {
    if (phase === "start") draft.begin();
    else if (phase === "end") draft.end();
    else if (deg != null) draft.change((before) => setPose(before, index, ids, { facing: deg }));
  });
  /** 무대 위 방향 원 */
  const ring = useMemo<FacingRing | null>(() => (on ? { ids, facing, onRotate: rotate } : null), [on, ids, facing, rotate]);
  const changeLevel = useEvent((next: number) => commit(setPose(doc, index, ids, { level: next })));
  const open = useEvent((list: string[]) => {
    selection.set(list);
    setOpenedFor(keyOf(list));
  });
  // 3D 보기에선 고르기만 하면 창이 뜨므로, 닫으면 고르기도 푼다
  const close = useEvent(() => {
    setOpenedFor(null);
    if (view3d) selection.clear();
  });

  return {
    on,
    ring,
    title: ids.length === 1 ? (doc.dancers.find((d) => d.id === ids[0])?.name ?? "") : t("{n}명", { n: ids.length }),
    /** 고른 사람들의 공통 몸 높이 (다르면 null) */
    level,
    changeLevel,
    open,
    close,
  };
}
