import { useMemo } from "react";
import { SETTINGS, useSavedFlag, useSavedSetting } from "@/lib/storage/useSavedSetting";

export type PlaybackSettings = ReturnType<typeof usePlaybackSettings>;

/** 재생 설정 (이 기기에 기억): 배속 · 볼륨 · 시작 카운트 · 소리 싱크 */
export function usePlaybackSettings() {
  const [rate, setRate] = useSavedSetting(SETTINGS.rate);
  const [volume, setVolume] = useSavedSetting(SETTINGS.volume);
  const [countdownSec, setCountdownSec] = useSavedSetting(SETTINGS.countdown);
  const [countInBeats, setCountInBeats] = useSavedFlag(SETTINGS.countInBeats);
  const [soundSync, setSoundSync] = useSavedSetting(SETTINGS.soundSync);
  return useMemo(
    () => ({
      rate,
      setRate,
      volume,
      setVolume,
      countdownSec,
      setCountdownSec,
      countInBeats,
      setCountInBeats,
      soundSync,
      setSoundSync,
    }),
    [rate, setRate, volume, setVolume, countdownSec, setCountdownSec, countInBeats, setCountInBeats, soundSync, setSoundSync],
  );
}
