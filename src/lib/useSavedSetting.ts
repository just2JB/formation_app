import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";
import { COUNTDOWN_OPTIONS, clampRate } from "@/model/formationModel";

/** 한 번 읽은 값: 다음에 화면을 열 때 바로 쓴다 */
const cache = new Map<string, number>();

type Setting = { key: string; fallback: number; /** 쓸 수 있는 값으로 고친다 (못 쓰면 null) */ clean: (raw: number) => number | null };

const unit = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : null);
const oneOf = (options: number[]) => (n: number) => (options.includes(n) ? n : null);

/** 무대 오른쪽 위 카운트 표시 방법 (웹 BEAT_DISPLAYS). 기기에는 몇 번째인지로 남긴다 */
export type BeatDisplay = "dots" | "big" | "small" | "off";
export const BEAT_DISPLAYS: [BeatDisplay, string][] = [
  ["dots", "점 + 숫자"],
  ["big", "큰 숫자"],
  ["small", "작게"],
  ["off", "숨김"],
];

/** 이 기기에 기억하는 재생 설정 (웹 editorStorage.js 와 같은 뜻 · 같은 기본값) */
export const SETTINGS = {
  volume: { key: "yeogi.local.volume.v1", fallback: 1, clean: unit },
  rate: { key: "yeogi.local.rate.v1", fallback: 1, clean: (n) => (Number.isFinite(n) ? clampRate(n) : null) },
  countdown: { key: "yeogi.local.countdown.v1", fallback: 0, clean: oneOf(COUNTDOWN_OPTIONS) },
  countInBeats: { key: "yeogi.local.countInBeats.v1", fallback: 0, clean: oneOf([0, 1]) },
  beat: { key: "yeogi.local.beat.v1", fallback: 0, clean: oneOf([0, 1]) },
  beatDisplay: { key: "yeogi.local.beatDisplay.v1", fallback: 0, clean: oneOf([0, 1, 2, 3]) },
  flashOne: { key: "yeogi.local.flashOne.v1", fallback: 0, clean: oneOf([0, 1]) },
  metronome: { key: "yeogi.local.metronome.v1", fallback: 0, clean: oneOf([0, 1]) },
  musicOff: { key: "yeogi.local.musicOff.v1", fallback: 0, clean: oneOf([0, 1]) },
  /** 홈에서 마지막에 본 쪽이 클라우드인지 */
  homeCloud: { key: "yeogi.local.homeCloud.v1", fallback: 0, clean: oneOf([0, 1]) },
  /** 동아리 계정 연동 안내를 닫았는지 */
  linkHintOff: { key: "yeogi.local.linkHintOff.v1", fallback: 0, clean: oneOf([0, 1]) },
  clickVolume: { key: "yeogi.local.clickVolume.v1", fallback: 0.7, clean: unit },
} satisfies Record<string, Setting>;

/** 숫자 설정 하나. 바꾸면 기기에 남긴다 */
export function useSavedSetting(setting: Setting): [number, (next: number) => void] {
  const { key, fallback, clean } = setting;
  const [value, setState] = useState(() => cache.get(key) ?? fallback);
  const touched = useRef(false);

  useEffect(() => {
    if (cache.has(key)) return;
    AsyncStorage.getItem(key)
      .then((raw) => {
        const saved = raw == null ? null : clean(Number(raw));
        // 불러오는 사이 이미 바꿨으면 그 값을 지킨다
        if (touched.current || saved == null) return;
        cache.set(key, saved);
        setState(saved);
      })
      .catch(() => {});
  }, [key, clean]);

  const save = useCallback(
    (raw: number) => {
      const next = clean(raw);
      if (next == null) return;
      touched.current = true;
      cache.set(key, next);
      setState(next);
      AsyncStorage.setItem(key, String(next)).catch(() => {});
    },
    [key, clean],
  );

  return [value, save];
}

/** 켜고 끄는 설정 */
export function useSavedFlag(setting: Setting): [boolean, (on: boolean) => void] {
  const [value, save] = useSavedSetting(setting);
  return [value === 1, useCallback((on: boolean) => save(on ? 1 : 0), [save])];
}
