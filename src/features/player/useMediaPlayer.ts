import type { VideoPlayer } from "expo-video";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";
import { PLAYS_AWAY, playAway } from "@/lib/media/playAway";
import { useVideoFile } from "@/lib/media/useVideoFile";
import { useVideoFollow } from "@/lib/media/useVideoFollow";
import type { PlayerItem } from "@/lib/storage/playerShelf";
import { SETTINGS, useSavedSetting } from "@/lib/storage/useSavedSetting";
import { createMediaEngine } from "@/model/mediaEngine";
import { resumeAt } from "@/model/playerItem";

const ANDROID = Platform.OS === "android";

/** 다른 것은 createMediaEngine 의 attach 가 정한다 */
function setup(player: VideoPlayer) {
  // 화면을 켜 둘지는 useAwake 가 정한다
  player.keepScreenOnWhilePlaying = false;
}

/** 이름과 장면은 알림과 잠금 화면에 보인다. iOS 는 기기에 있는 그림을 보이지 못한다 */
const sourceOf = ({ uri, name, thumbUri }: PlayerItem) => ({
  uri,
  metadata: { title: name, artwork: (ANDROID && thumbUri) || undefined },
});

/** 영상 · 음원 파일 하나를 트는 재생기 (model/mediaEngine.js). 화면을 끄거나 다른 앱으로 가도 소리는 이어진다 */
export function useMediaPlayer(item: PlayerItem) {
  /** 트는 동안 이름이나 장면이 바뀌어도 다시 열지 않는다 */
  const [source] = useState(() => sourceOf(item));
  const { player, onPlaced } = useVideoFile(source, item.video, setup);
  /** 처음 열었을 때의 값. 재생하는 동안 저장한 값이 바뀌어도 다시 만들지 않는다 */
  const [start] = useState(() => ({
    video: item.video,
    atMs: resumeAt(item),
    durationMs: item.durationMs,
    rate: item.rate,
    loop: item.loop,
    repeat: item.repeat,
    pausesItself: ANDROID,
    splitButtons: ANDROID,
  }));
  const engine = useMemo(() => createMediaEngine(player, start), [player, start]);
  const state = useSyncExternalStore(engine.subscribe, engine.getState, engine.getState);

  const [sync, setSync] = useSavedSetting(SETTINGS.soundSync);
  useEffect(() => engine.setSync(sync), [engine, sync]);
  const split = useSoundApart(player, item.video && sync !== 0);
  const { sound } = split;
  useEffect(() => (sound ? engine.attach(sound) : undefined), [engine, sound]);

  // 앱이 화면에 없어도 이어서 튼다. 그러지 못하는 곳에서는 멈췄다가, 돌아오면 보던 자리에서 이어 튼다
  // (재생기에 맡기면 화면에 그리는 것은 멈추기만 하고, 그리지 않는 것(따로 트는 소리)은 멈추지도 않는다)
  const [away, setAway] = useState(false);
  useEffect(() => {
    let back = false;
    const sub = AppState.addEventListener("change", (now) => {
      if (now !== "background" && now !== "active") return;
      const gone = now === "background";
      setAway(gone);
      engine.setAway(gone);
      if (PLAYS_AWAY) return;
      if (gone) {
        back = engine.getState().playing;
        if (back) engine.pause();
      } else if (back) {
        back = false;
        engine.play();
      }
    });
    return () => sub.remove();
  }, [engine]);
  // 따로 튼 소리만 이어지고 그림은 멈춰 있다가, 돌아오면 소리가 있는 데로 온다
  useVideoFollow(player, split.follows && !away, {
    clock: engine.clock,
    rate: state.rate,
    offsetMs: 0,
    durationMs: state.durationMs,
    loud: false,
    onStopped: ANDROID ? engine.pause : undefined,
  });

  return { ...engine, ...state, source, player, onPlaced, sync, setSync, split };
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

  const sound = apart ?? (waits && opened === undefined ? null : picture);
  useEffect(() => {
    if (sound !== picture) playAway(picture, false);
    if (sound) playAway(sound, true);
  }, [picture, sound]);

  return {
    /** 지금 소리를 낼 재생기 (아직 기다리는 중이면 null) */
    sound,
    apart: quiet,
    /** 그림이 소리를 따라갈 준비가 됐다 */
    follows: quiet && drawn,
    /** 소리를 맡을 재생기를 열어 둔다 */
    needed: wanted || early || used,
    prepare,
    onOpen: setOpened,
  };
}
