import { useCallback, useMemo, useRef, useState } from "react";
import type { GestureResponderEvent, LayoutChangeEvent } from "react-native";
import { useBoxSize } from "@/lib/hooks/useBoxSize";

/** 타임라인을 접고 펴는 손잡이 줄의 높이 */
export const FOLD_HANDLE_H = 20;

type Options = {
  /** 가로 배치를 쓰는 중 */
  on: boolean;
  /** 타임라인을 접어 무대 아래쪽을 비워 둔다 (영상 맞추기). 끝나면 그 전으로 돌아간다 */
  makeRoom: boolean;
  /** 접어 두었어도 펴 둔다 (젤리가 타임라인의 버튼을 가리키는 동안) */
  open: boolean;
};

export type Landscape = ReturnType<typeof useLandscape>;

/** 폰 가로 (웹 21-landscape.css): 본문은 세로로 스크롤하고, 타임라인은 재생 줄 위에 떠서 무대 아래쪽을 덮는다 */
export function useLandscape({ on, makeRoom, open }: Options) {
  const [folded, setFolded] = useState(false);
  /** 비워 두는 동안 손잡이로 다시 폈는지 */
  const [peeking, setPeeking] = useState(false);
  const [madeRoom, setMadeRoom] = useState(makeRoom);
  if (madeRoom !== makeRoom) {
    setMadeRoom(makeRoom);
    setPeeking(false);
  }
  const toggleFold = useCallback(
    () => (makeRoom ? setPeeking((v) => !v) : setFolded((v) => !v)),
    [makeRoom],
  );
  const down = !open && (makeRoom ? !peeking : folded);

  const body = useBoxSize();
  const dock = useBoxSize();
  const [contentH, setContentH] = useState(0);
  const onContentSize = useCallback((_w: number, h: number) => setContentH(Math.round(h)), []);
  const [timelineH, setTimelineH] = useState(0);
  /** 본문 안에서 무대 칸의 아래 끝 */
  const [stageEnd, setStageEnd] = useState(0);

  // 무대를 누르고 있는 동안에는 본문 스크롤을 멈춘다 (iOS 는 자식이 응답자여도 스크롤이 끌기를 가로챈다)
  const fingersRef = useRef(new Set<number>());
  const [touching, setTouching] = useState(false);
  // 배치가 바뀌면 무대가 다시 그려져 손가락을 뗀 알림이 안 올 수 있다
  const [wasOn, setWasOn] = useState(on);
  if (wasOn !== on) {
    setWasOn(on);
    setTouching(false);
  }
  const stage = useMemo(() => {
    const onTouchEnd = ({ nativeEvent: e }: GestureResponderEvent) => {
      const fingers = fingersRef.current;
      for (const t of e.changedTouches?.length ? e.changedTouches : [e]) fingers.delete(Number(t.identifier));
      // 화면에 남은 손가락이 없으면 (놓친 끝 알림이 있어도) 비운다
      if ((e.touches?.length ?? 0) === 0) fingers.clear();
      if (fingers.size === 0) setTouching(false);
    };
    return {
      onLayout: ({ nativeEvent: { layout } }: LayoutChangeEvent) => setStageEnd(Math.round(layout.y + layout.height)),
      onTouchStart: ({ nativeEvent: e }: GestureResponderEvent) => {
        const started = e.changedTouches?.length ? e.changedTouches : [e];
        // 화면의 첫 손가락이면 전에 남은 기록은 낡은 것이다
        if ((e.touches?.length ?? 0) <= started.length) fingersRef.current.clear();
        for (const t of started) fingersRef.current.add(Number(t.identifier));
        setTouching(true);
      },
      onTouchEnd,
      onTouchCancel: onTouchEnd,
    };
  }, []);

  return {
    body,
    dock,
    /** 본문이 넘쳐서 스크롤할 수 있다 */
    scrolls: contentH > body.size.h + 1 && !touching,
    onContentSize,
    /** 무대 칸에 펼쳐 넣는다 */
    stage,
    folded: down,
    toggleFold,
    onTimelineHeight: setTimelineH,
    /** 펴 둔 타임라인(손잡이까지)이 무대 아래쪽을 덮은 높이 */
    covered: on && !down && timelineH > 0 ? Math.max(0, stageEnd - (body.size.h - timelineH - FOLD_HANDLE_H)) : 0,
  };
}
