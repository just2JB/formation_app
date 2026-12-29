import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useSyncExternalStore } from "react";
import { COUNTDOWN_OPTIONS, clampRate } from "@/model/formationModel";
import { k, LANGS, type Words } from "@/model/i18n";
import { REPEAT } from "@/model/playerQueue";
import { cleanSync } from "@/model/soundSync";
import { readKeys } from "./readKeys";

type Setting = { key: string; fallback: number; /** 쓸 수 있는 값으로 고친다 (못 쓰면 null) */ clean: (raw: number) => number | null };

const unit = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : null);
const oneOf = (options: number[]) => (n: number) => (options.includes(n) ? n : null);

/** 무대 오른쪽 위 카운트 표시 방법 (웹 BEAT_DISPLAYS). 기기에는 몇 번째인지로 남긴다 */
export type BeatDisplay = "dots" | "big" | "small" | "off";
export const BEAT_DISPLAYS: [BeatDisplay, Words][] = [
  ["dots", k("점 + 숫자")],
  ["big", k("큰 숫자")],
  ["small", k("작게")],
  ["off", k("숨김")],
];

/** 이 기기에 기억하는 설정. 재생에 관한 것은 웹 editorStorage.js 와 뜻 · 기본값이 같다 */
export const SETTINGS = {
  /** 화면의 말: 0 은 기기의 말, 그다음은 LANGS 의 몇 번째인지 */
  language: { key: "yeogi.local.language.v1", fallback: 0, clean: oneOf([0, ...LANGS.map((_, i) => i + 1)]) },
  volume: { key: "yeogi.local.volume.v1", fallback: 1, clean: unit },
  rate: { key: "yeogi.local.rate.v1", fallback: 1, clean: (n) => (Number.isFinite(n) ? clampRate(n) : null) },
  countdown: { key: "yeogi.local.countdown.v1", fallback: 0, clean: oneOf(COUNTDOWN_OPTIONS) },
  countInBeats: { key: "yeogi.local.countInBeats.v1", fallback: 0, clean: oneOf([0, 1]) },
  /** 소리 싱크 (ms). 듣는 기기에 따라 다르므로 대형이 아니라 이 기기에 남긴다 */
  soundSync: { key: "yeogi.local.soundSync.v1", fallback: 0, clean: cleanSync },
  beat: { key: "yeogi.local.beat.v1", fallback: 0, clean: oneOf([0, 1]) },
  beatDisplay: { key: "yeogi.local.beatDisplay.v1", fallback: 0, clean: oneOf([0, 1, 2, 3]) },
  flashOne: { key: "yeogi.local.flashOne.v1", fallback: 0, clean: oneOf([0, 1]) },
  metronome: { key: "yeogi.local.metronome.v1", fallback: 0, clean: oneOf([0, 1]) },
  musicOff: { key: "yeogi.local.musicOff.v1", fallback: 0, clean: oneOf([0, 1]) },
  /** 홈에서 마지막에 본 쪽이 클라우드인지 */
  homeCloud: { key: "yeogi.local.homeCloud.v1", fallback: 0, clean: oneOf([0, 1]) },
  clickVolume: { key: "yeogi.local.clickVolume.v1", fallback: 0.7, clean: unit },
  /** 플레이어의 반복 (REPEAT) */
  playerRepeat: { key: "yeogi.local.playerRepeat.v1", fallback: REPEAT.off, clean: oneOf(Object.values(REPEAT)) },
  /** 젤리 도우미: 켜고 끄기 · 색 · 캐릭터 · 테두리 (features/helper/look.ts 의 몇 번째인지) · 첫 연습을 권했는지 */
  helper: { key: "yeogi.local.helper.v1", fallback: 1, clean: oneOf([0, 1]) },
  helperColor: { key: "yeogi.local.helperColor.v1", fallback: 0, clean: oneOf([0, 1, 2, 3, 4, 5, 6]) },
  helperFigure: { key: "yeogi.local.helperFigure.v1", fallback: 0, clean: oneOf([0, 1, 2, 3, 4, 5, 6]) },
  helperRing: { key: "yeogi.local.helperRing.v1", fallback: 0, clean: oneOf([0, 1, 2, 3, 4, 5, 6]) },
  /** 본 사용법 영상 (features/helper/ClipCard.tsx clipBit 를 더한 값) */
  helperClips: { key: "yeogi.local.helperClips.v1", fallback: 0, clean: (n) => (Number.isInteger(n) && n >= 0 && n < 256 ? n : null) },
  helperMet: { key: "yeogi.local.helperMet.v1", fallback: 0, clean: oneOf([0, 1]) },
} satisfies Record<string, Setting>;

const values = new Map<string, number>();
const listeners = new Set<() => void>();
const tellAll = () => listeners.forEach((fn) => fn());
export function subscribeSettings(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** 켤 때 한꺼번에 읽는다: 화면에서 하나씩 읽으면 도착할 때마다 화면 전체를 다시 그리게 된다 */
export async function loadSettings(): Promise<void> {
  const all: Setting[] = Object.values(SETTINGS);
  const saved = await readKeys(all.map((s) => s.key));
  all.forEach(({ key, clean }, i) => {
    const raw = saved[i];
    const value = raw == null ? null : clean(Number(raw));
    // 읽는 사이 이미 바꿨으면 그 값을 지킨다
    if (value != null && !values.has(key)) values.set(key, value);
  });
  tellAll();
}

/** 지금 값 (화면 밖에서 읽을 때) */
export const savedSetting = ({ key, fallback }: Setting) => values.get(key) ?? fallback;

/** 숫자 설정 하나. 바꾸면 기기에 남긴다 */
export function useSavedSetting(setting: Setting): [number, (next: number) => void] {
  const { key, clean } = setting;
  const read = () => savedSetting(setting);
  const value = useSyncExternalStore(subscribeSettings, read, read);
  const save = useCallback(
    (raw: number) => {
      const next = clean(raw);
      if (next == null || next === values.get(key)) return;
      values.set(key, next);
      tellAll();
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
