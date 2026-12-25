import { useMemo, useState } from "react";
import { useEvent } from "@/lib/hooks/useEvent";

type Options = {
  onStart: () => void;
  onPreview: (index: number, holdMs: number) => void;
  onEnd: () => void;
};

/** 카드 오른쪽 끝 손잡이가 부르는 것 */
export type HoldResize = {
  start: (index: number) => void;
  move: (index: number, holdMs: number) => void;
  end: () => void;
};

/**
 * 카드 오른쪽 끝을 끌어 머무는 시간 바꾸기.
 * @returns resizing: 길이를 끄는 중인 카드 번호 (없으면 null) · resize: 손잡이에 넘기는 것 (늘 같은 것)
 */
export function useHoldResize({ onStart, onPreview, onEnd }: Options) {
  const [resizing, setResizing] = useState<number | null>(null);
  const start = useEvent((index: number) => {
    setResizing(index);
    onStart();
  });
  const move = useEvent(onPreview);
  const end = useEvent(() => {
    setResizing(null);
    onEnd();
  });
  const resize = useMemo<HoldResize>(() => ({ start, move, end }), [start, move, end]);
  return { resizing, resize };
}
