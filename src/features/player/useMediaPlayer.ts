import type { VideoPlayer, VideoSource } from "expo-video";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { AppState, Platform } from "react-native";
import { useEvent } from "@/lib/hooks/useEvent";
import { PLAYS_AWAY, playAway } from "@/lib/media/playAway";
import { useVideoFile } from "@/lib/media/useVideoFile";
import { useVideoFollow } from "@/lib/media/useVideoFollow";
import type { PlayerItem, PlayerPatch } from "@/lib/storage/playerShelf";
import { SETTINGS, useSavedSetting } from "@/lib/storage/useSavedSetting";
import { withLoopOn } from "@/model/loop";
import { createMediaEngine } from "@/model/mediaEngine";
import { resumeAt } from "@/model/playerItem";
import type { Voice } from "./SoundPlayer";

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

/** 파일을 틀기 시작할 때의 값. 트는 동안 저장한 값이나 이름이 바뀌어도 다시 열지 않는다 */
const startOf = (item: PlayerItem, opened: boolean) => ({
  id: item.id,
  source: sourceOf(item),
  video: item.video,
  durationMs: item.durationMs,
  rate: item.rate,
  // 앞 파일에 이어서 트는 파일은 처음부터 끝까지 튼다
  atMs: opened ? resumeAt(item) : 0,
  loop: opened ? item.loop : withLoopOn(item.loop, false),
  playing: !opened,
  repeat: false,
  pausesItself: ANDROID,
  splitButtons: ANDROID,
});

type Options = {
  /** 목록이나 다른 앱에서 연 파일인지. 아니면 앞 파일에 이어서 튼다 */
  opened: boolean;
  /** 끝나면 이 파일을 처음부터 */
  again: boolean;
  /** 다 틀었을 때: 다음 파일로 넘어갔으면 참 */
  onEnd: () => boolean;
};

/**
 * 영상 · 음원 파일을 트는 재생기 (model/mediaEngine.js). 화면을 끄거나 다른 앱으로 가도 소리는 이어진다.
 * 파일이 바뀌어도 재생기는 그대로 쓴다: 안드로이드는 앱이 화면에 없는 동안 새 재생기로 소리를 이어 낼 수 없다.
 */
export function useMediaPlayer(item: PlayerItem, { opened, again, onEnd }: Options) {
  const [start, setStart] = useState(() => startOf(item, opened));
  if (start.id !== item.id) setStart(startOf(item, opened));
  const { source, video } = start;
  const away = useAway();
  const [sync, setSync] = useSavedSetting(SETTINGS.soundSync);

  // 앱이 화면에 없는 동안에는 소리를 나누지 않는다: 볼 사람이 없고, 소리를 다른 재생기로 넘길 수도 없다
  const split = useSoundApart(source, video, sync !== 0 && !away);
  const { apart, waiting } = split;
  const quiet = apart != null || waiting;
  const { player, onPlaced, loaded } = useVideoFile(source, video && !away, setup, {
    // 소리를 넘긴 뒤에는 그림이 보일 때만 연다
    hold: quiet && (!video || away),
    still: quiet || start.atMs > 0,
  });
  const drawn = useSilentPicture(player, quiet, source, loaded);

  /** 소리를 내는 재생기. 파일이 바뀌어도 같다 (아직 정하지 못했으면 null) */
  const owner = apart ?? (waiting ? null : player);
  useEffect(() => {
    if (owner !== player) playAway(player, false);
    if (owner) playAway(owner, true);
  }, [owner, player]);

  const engine = useMemo(() => createMediaEngine(player, start), [player, start]);
  const state = useSyncExternalStore(engine.subscribe, engine.getState, engine.getState);
  useEffect(() => engine.setSync(sync), [engine, sync]);
  useEffect(() => engine.setRepeat(again), [engine, again]);
  const next = useEvent(onEnd);
  useEffect(() => engine.setNext(next), [engine, next]);
  useEffect(() => engine.setAway(away), [engine, away]);
  // 재생기에 이 파일이 들어온 다음부터 소식을 듣는다
  const sound = (apart ? split.ready : loaded === source) ? owner : null;
  useEffect(() => (sound ? engine.attach(sound) : undefined), [engine, sound]);

  // 앱이 화면에 없으면 틀지 못하는 곳에서는 멈췄다가, 돌아오면 보던 자리에서 이어 튼다
  // (재생기에 맡기면 화면에 그리는 것은 멈추기만 하고, 그리지 않는 것(따로 트는 소리)은 멈추지도 않는다)
  useEffect(() => {
    if (PLAYS_AWAY) return undefined;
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
  // 따로 튼 소리만 이어지고 그림은 멈춰 있다가, 돌아오면 소리가 있는 데로 온다
  useVideoFollow(player, apart != null && video && drawn && !away, {
    clock: engine.clock,
    rate: state.rate,
    offsetMs: 0,
    durationMs: state.durationMs,
    loud: false,
    onStopped: ANDROID ? engine.pause : undefined,
  });

  /** 파일에 남겨 둘 것. 이어서 트느라 꺼 둔 구간 반복은 만지지 않았으면 남기지 않는다 */
  const keep = useCallback((): PlayerPatch => {
    const { rate, loop, durationMs } = engine.getState();
    return { atMs: engine.clock.now(), rate, durationMs, ...(loop !== start.loop && { loop }) };
  }, [engine, start]);

  return { ...engine, ...state, source, player, onPlaced, sync, setSync, split, keep };
}

export type MediaPlayer = ReturnType<typeof useMediaPlayer>;

/** 앱이 화면에 없는지 (다른 앱에 갔거나 화면을 껐다) */
function useAway() {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const sub = AppState.addEventListener("change", (now) => {
      if (now === "background" || now === "active") setAway(now === "background");
    });
    return () => sub.remove();
  }, []);
  return away;
}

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

/** 소리를 넘긴 그림. 돌려주는 값: 지금 파일의 그림이 소리를 따라갈 준비가 됐는지 */
function useSilentPicture(picture: VideoPlayer, quiet: boolean, source: VideoSource, loaded: VideoSource) {
  const [drawn, setDrawn] = useState<VideoSource>(null);
  useEffect(() => hush(picture, quiet), [picture, quiet]);
  useEffect(() => {
    if (!quiet) return undefined;
    // 앞 파일의 그림이 남은 데를 이어서 틀지 않게
    picture.pause();
    if (loaded !== source) return undefined;
    const look = (status: string) => {
      if (status === "readyToPlay") setDrawn(source);
    };
    look(picture.status);
    const sub = picture.addListener("statusChange", (e) => look(e.status));
    return () => sub.remove();
  }, [picture, quiet, source, loaded]);
  return drawn === source;
}

/**
 * 영상의 그림과 소리를 따로 튼다: 한 재생기로는 소리만 옮길 수 없어, 소리 싱크를 맞춘 영상은 같은 파일을 하나 더 열어
 * 소리를 맡기고 (SoundPlayer) 그림은 소리 없이 따라가게 한다. 한 번 나누면 화면을 나갈 때까지 소리는 그 재생기가 낸다.
 */
function useSoundApart(source: VideoSource, video: boolean, tuned: boolean) {
  const wanted = video && tuned;
  const [voice, setVoice] = useState<Voice | null>(null);
  const onOpen = useCallback(
    (next: Voice) =>
      setVoice((now) => (now && now.player === next.player && now.source === next.source && now.ok === next.ok ? now : next)),
    [],
  );
  /** 소리를 맡을 재생기가 이 파일을 열었거나 열지 못했다 */
  const ready = voice != null && voice.source === source;
  const [used, setUsed] = useState(false);
  if (!used && wanted && ready && voice.ok) setUsed(true);
  /** 곧 맞출 것 같으면 미리 열어 둔다 (조절 막대를 펼쳤을 때) */
  const [early, setEarly] = useState(false);
  const prepare = useCallback(() => setEarly(true), []);
  /** 파일을 열 때부터 맞춰 둔 값이 있으면 소리가 열릴 때까지 기다렸다가 같이 튼다 */
  const [first, setFirst] = useState({ source, waits: wanted });
  if (first.source !== source) setFirst({ source, waits: wanted });

  return {
    /** 소리를 따로 내는 재생기 (나누지 않았으면 null) */
    apart: used && voice ? voice.player : null,
    ready,
    waiting: !used && wanted && first.waits && !ready,
    /** 소리를 맡을 재생기를 열어 둔다 */
    needed: used || (video && (wanted || early)),
    prepare,
    onOpen,
  };
}
