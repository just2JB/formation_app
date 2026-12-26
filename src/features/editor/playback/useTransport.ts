import { useMemo } from "react";
import { useEvent } from "@/lib/hooks/useEvent";
import { t } from "@/model/i18n";
import type { Playback } from "./usePlayback";

export type Transport = ReturnType<typeof useTransport>;

/** 재생 버튼들이 쓰는 값. 재생 상태가 바뀔 때만 새로 만든다 (끄는 프레임마다 재생 줄을 다시 그리지 않게) */
export function useTransport(play: Playback, scrub: (ms: number) => void) {
  const { time, endMs, playing, counting, waiting, loop, setLoopPoint, setLoopOn, clearLoop } = play;
  const toggle = useEvent(() => {
    // 박자로 셀 때는 이미 재생 중이다: 세는 도중이라도 멈춘다. 준비 중에 다시 누르면 취소
    if (playing || waiting) play.pause();
    else if (counting) play.cancelCountIn();
    else play.play();
  });
  const rewind = useEvent(() => scrub(0));
  return useMemo(
    () => ({
      time,
      endMs,
      playing,
      /** 재생 중이거나 시작 카운트를 세는 중 */
      busy: playing || counting,
      waiting,
      label: playing ? t("일시정지") : counting ? t("카운트 취소") : t("재생"),
      toggle,
      rewind,
      loop,
      setLoopPoint,
      setLoopOn,
      clearLoop,
    }),
    [time, endMs, playing, counting, waiting, toggle, rewind, loop, setLoopPoint, setLoopOn, clearLoop],
  );
}
