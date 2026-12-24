import { useCallback, useMemo, useRef, useState } from "react";
import type { GestureResponderEvent } from "react-native";
import { usePan } from "@/lib/hooks/usePan";
import { formationTimes, moveFormation } from "@/model/formationModel";
import type { Formation, FormationTime } from "@/model/types";

/** 이만큼 움직여야 옮기는 것으로 본다 (px) */
const DRAG_PX = 8;

type Options = {
  formations: Formation[];
  times: FormationTime[];
  pxPerMs: number;
  onReorder: (from: number, to: number) => void;
  /** x · y: 뗀 자리 (화면 기준) */
  onMenu: (index: number, x: number, y: number) => void;
};

const middle = (t: FormationTime) => (t.start + t.end) / 2;

/** 카드를 byMs 만큼 끌면 몇 번째가 되는지: 카드 가운데가 지나온 카드만큼 뒤로 */
function dropIndex(times: FormationTime[], from: number, byMs: number) {
  if (!times[from]) return from;
  const at = middle(times[from]) + byMs;
  return times.filter((t, i) => i !== from && at > middle(t)).length;
}

/**
 * 카드 순서 바꾸기: 꾹 누르면 카드가 들리고(lift), 끌어서 놓으면 그 자리로 간다. 들었다가 그대로 놓으면 메뉴.
 * @returns reorder: 든 카드의 번호(from), 놓으면 될 번호(to), 끈 거리(dx) ·
 *   placed: 놓으면 될 순서로 본 카드마다의 번호와 시간 (대형 id 로 찾는다) · pan, onTouchEnd, onTouchCancel: 카드를 담은 뷰에 단다
 */
export function useCardReorder({ formations, times, pxPerMs, onReorder, onMenu }: Options) {
  const [reorder, setReorder] = useState<{ from: number; to: number; dx: number } | null>(null);
  const liftedRef = useRef<{ from: number; to: number; dragged: boolean } | null>(null);

  const lift = useCallback((index: number) => {
    liftedRef.current = { from: index, to: index, dragged: false };
    setReorder({ from: index, to: index, dx: 0 });
  }, []);
  const putDown = () => {
    liftedRef.current = null;
    setReorder(null);
  };
  const drop = (e: GestureResponderEvent) => {
    const lifted = liftedRef.current;
    if (!lifted) return;
    putDown();
    if (!lifted.dragged) onMenu(lifted.from, e.nativeEvent.pageX, e.nativeEvent.pageY);
    else if (lifted.to !== lifted.from) onReorder(lifted.from, lifted.to);
  };

  const pan = usePan({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: () => liftedRef.current != null,
    onMoveShouldSetPanResponderCapture: () => liftedRef.current != null,
    onPanResponderMove: (_e, { dx }) => {
      const lifted = liftedRef.current;
      if (!lifted) return;
      if (Math.abs(dx) > DRAG_PX) lifted.dragged = true;
      lifted.to = dropIndex(times, lifted.from, dx / pxPerMs);
      setReorder({ from: lifted.from, to: lifted.to, dx });
    },
    onPanResponderRelease: drop,
    onPanResponderTerminate: putDown,
  });
  // 움직이지 않고 떼면 위의 끌기는 시작한 적이 없다
  const onTouchEnd = (e: GestureResponderEvent) => {
    if (liftedRef.current && !liftedRef.current.dragged) drop(e);
  };

  const from = reorder?.from;
  const to = reorder?.to;
  const placed = useMemo(() => {
    if (from == null || to == null) return null;
    const moved: Formation[] = moveFormation({ formations }, from, to).formations;
    const movedTimes: FormationTime[] = formationTimes({ formations: moved });
    return new Map(moved.map((f, i) => [f.id, { index: i, time: movedTimes[i] }]));
  }, [formations, from, to]);

  return { reorder, placed, lift, pan, onTouchEnd, onTouchCancel: putDown };
}
