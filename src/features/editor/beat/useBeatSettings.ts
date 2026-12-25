import { useMemo } from "react";
import { BEAT_DISPLAYS, SETTINGS, useSavedFlag, useSavedSetting } from "@/lib/storage/useSavedSetting";
import { tempoGrid } from "@/model/formationModel";
import type { ChoreoDoc, TempoGrid } from "@/model/types";

export type BeatSettings = ReturnType<typeof useBeatSettings>;

/** 박자 카운트 설정 (이 기기에 기억) 과 이 대형의 박 계산표 */
export function useBeatSettings({ bpm, beatOffsetMs, tempoChanges }: Pick<ChoreoDoc, "bpm" | "beatOffsetMs" | "tempoChanges">) {
  const [enabled, setEnabled] = useSavedFlag(SETTINGS.beat);
  const [metronome, setMetronome] = useSavedFlag(SETTINGS.metronome);
  const [musicOff, setMusicOff] = useSavedFlag(SETTINGS.musicOff);
  const [clickVolume, setClickVolume] = useSavedSetting(SETTINGS.clickVolume);
  const [displayAt, setDisplayAt] = useSavedSetting(SETTINGS.beatDisplay);
  const [flashOne, setFlashOne] = useSavedFlag(SETTINGS.flashOne);
  /** 템포 구간까지 담은 박 계산표. 템포를 정하지 않았으면 null */
  const grid = useMemo<TempoGrid | null>(
    () => (bpm ? tempoGrid(bpm, beatOffsetMs, tempoChanges) : null),
    [bpm, beatOffsetMs, tempoChanges],
  );
  return useMemo(() => {
    const display = BEAT_DISPLAYS[displayAt][0];
    const countGrid = enabled ? grid : null;
    return {
      grid,
      /** 박자 카운트를 켰을 때만 있는 박 계산표 */
      countGrid,
      enabled,
      setEnabled,
      metronome,
      setMetronome,
      musicOff,
      setMusicOff,
      clickVolume,
      setClickVolume,
      /** 카운트 표시 방법 · BEAT_DISPLAYS 에서 몇 번째인지 */
      display,
      displayAt,
      setDisplayAt,
      flashOne,
      setFlashOne,
      /** 무대 오른쪽 위에 카운트가 나온다 */
      counted: countGrid != null && display !== "off",
      /** 음악은 끄고 박 소리만 듣는 중 */
      clicksOnly: countGrid != null && musicOff,
    };
  }, [
    grid,
    enabled,
    setEnabled,
    metronome,
    setMetronome,
    musicOff,
    setMusicOff,
    clickVolume,
    setClickVolume,
    displayAt,
    setDisplayAt,
    flashOne,
    setFlashOne,
  ]);
}
