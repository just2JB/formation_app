import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { useVideoFile } from "@/lib/media/useVideoFile";
import type { PlayerItem } from "@/lib/storage/playerShelf";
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
  useEffect(() => engine.attach(), [engine]);
  const state = useSyncExternalStore(engine.subscribe, engine.getState, engine.getState);
  return { ...engine, ...state, player, onPlaced };
}

export type MediaPlayer = ReturnType<typeof useMediaPlayer>;
