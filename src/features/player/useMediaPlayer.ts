import type { VideoPlayer } from "expo-video";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";
import { useVideoFile } from "@/lib/media/useVideoFile";
import { useVideoFollow } from "@/lib/media/useVideoFollow";
import type { PlayerItem } from "@/lib/storage/playerShelf";
import { SETTINGS, useSavedSetting } from "@/lib/storage/useSavedSetting";
import { createMediaEngine } from "@/model/mediaEngine";
import { resumeAt } from "@/model/playerItem";

/** 화면을 열 때는 재생기에 따로 정해 줄 것이 없다 (createMediaEngine 의 attach 가 한다) */
const nothing = () => {};

/** 영상 · 음원 파일 하나를 트는 재생기 (model/mediaEngine.js). 다른 앱으로 가면 멈춘다 */
export function useMediaPlayer(item: PlayerItem) {
  const { player, onPlaced } = useVideoFile(item.uri, item.video, nothing);
  /** 처음 열었을 때의 값. 재생하는 동안 저장한 값이 바뀌어도 다시 만들지 않는다 */
  const [start] = useState(() => ({
    video: item.video,
    atMs: resumeAt(item),
    durationMs: item.durationMs,
    rate: item.rate,
    loop: item.loop,
    repeat: item.repeat,
    pausesItself: Platform.OS === "android",
  }));
  const engine = useMemo(() => createMediaEngine(player, start), [player, start]);
  const state = useSyncExternalStore(engine.subscribe, engine.getState, engine.getState);

  const [sync, setSync] = useSavedSetting(SETTINGS.soundSync);
  useEffect(() => engine.setSync(sync), [engine, sync]);
  const split = useSoundApart(player, item.video && sync !== 0);
  const { sound } = split;
  useEffect(() => (sound ? engine.attach(sound) : undefined), [engine, sound]);
  useVideoFollow(player, split.follows, { clock: engine.clock, rate: state.rate, offsetMs: 0, durationMs: state.durationMs, loud: false });

  // 다른 앱으로 가면 멈추고, 돌아오면 보던 자리에서 이어 튼다.
  // 재생기에 맡기면 화면에 그리는 것은 멈추기만 하고, 그리지 않는 것(따로 트는 소리)은 멈추지도 않는다
  useEffect(() => {
    let back = false;
    const sub = AppState.addEventListener("change", (now) => {
      if (now === "background") {
        back = engine.getState().playing;
        if (back) engine.pause();
      } else if (now === "active" && back) {
        back = false;
        engine.play();
      }
    });
    return () => sub.remove();
  }, [engine]);

  return { ...engine, ...state, player, onPlaced, sync, setSync, split };
}

export type MediaPlayer = ReturnType<typeof useMediaPlayer>;

/** 소리를 다른 재생기에 넘긴 그림은 소리 없이 세워 둔다. 위치도 더 알리지 않는다 */
function hush(picture: VideoPlayer, quiet: boolean) {
  if (quiet) {
    picture.pause();
    picture.loop = false;
    picture.timeUpdateEventInterval = 0;
  }
  picture.audioMixingMode = quiet ? "mixWithOthers" : "auto";
  picture.muted = quiet;
}

/**
 * 영상의 그림과 소리를 따로 튼다: 한 재생기로는 소리만 옮길 수 없어, 소리 싱크를 맞춘 영상은 같은 파일을 하나 더 열어
 * 소리를 맡기고 (SoundPlayer) 그림은 소리 없이 따라가게 한다. 한 번 나누면 화면을 나갈 때까지 그대로 둔다.
 */
function useSoundApart(picture: VideoPlayer, wanted: boolean) {
  /** 소리를 맡을 재생기 (여는 중이면 undefined, 못 열었으면 null) */
  const [opened, setOpened] = useState<VideoPlayer | null>();
  const [used, setUsed] = useState(false);
  if (!used && wanted && opened) setUsed(true);
  const apart = used && opened ? opened : null;
  /** 곧 맞출 것 같으면 미리 열어 둔다 (조절 막대를 펼쳤을 때) */
  const [early, setEarly] = useState(false);
  const prepare = useCallback(() => setEarly(true), []);
  /** 처음부터 맞춰 둔 값이 있으면 소리가 열릴 때까지 기다렸다가 같이 튼다 */
  const [waits] = useState(wanted);
  const [drawn, setDrawn] = useState(false);

  const quiet = apart != null;
  useEffect(() => {
    hush(picture, quiet);
    if (!quiet) return undefined;
    const look = (status: string) => {
      if (status === "readyToPlay") setDrawn(true);
    };
    look(picture.status);
    const sub = picture.addListener("statusChange", (e) => look(e.status));
    return () => sub.remove();
  }, [picture, quiet]);

  return {
    /** 지금 소리를 낼 재생기 (아직 기다리는 중이면 null) */
    sound: apart ?? (waits && opened === undefined ? null : picture),
    apart: quiet,
    /** 그림이 소리를 따라갈 준비가 됐다 */
    follows: quiet && drawn,
    /** 소리를 맡을 재생기를 열어 둔다 */
    needed: wanted || early || used,
    prepare,
    onOpen: setOpened,
  };
}
