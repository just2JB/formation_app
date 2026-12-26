import type { VideoPlayer } from "expo-video";
import { useEffect, useRef } from "react";
import { Platform } from "react-native";

/** 볼륨 막대를 끄는 동안 이만큼씩 띄워서 넣는다 (ms) */
const GAP_MS = 80;

/**
 * 앞서 넣은 값이 재생기에 들어갈 때까지 기다린다 (자리를 물으면 시킨 일이 다 된 뒤에 답이 온다).
 * 안드로이드의 expo-video 는 볼륨을 조금 뒤에 바꾸고, 바뀌었다는 소식을 받으면 그 값을 한 번 더 넣는다.
 * 그사이에 다른 값을 넣으면 두 값 사이를 끝없이 오가서 소리가 커졌다 작아졌다 한다.
 */
const settle = (player: VideoPlayer) => (Platform.OS === "android" ? player.currentTime : 0);

function tune(player: VideoPlayer, level: number | null, withMusic: boolean) {
  const muted = level == null;
  // 소리 켜기와 겹쳐 다른 앱 소리를 잘못 끊지 않게, 섞는 방법을 먼저 정한다
  player.audioMixingMode = withMusic || muted ? "mixWithOthers" : "auto";
  if (level != null) {
    settle(player);
    player.volume = level;
  }
  if (player.muted !== muted) {
    settle(player);
    player.muted = muted;
  }
}

/**
 * 영상이 내는 소리. ready 전에는 재생기를 만들 때 정한 대로 둔다.
 * level: 볼륨 0~1, 소리를 끄면 null · withMusic: 음악을 따로 틀고 있다 (다른 소리를 끊지 않고 같이 낸다)
 */
export function useVideoSound(player: VideoPlayer, ready: boolean, level: number | null, withMusic: boolean) {
  /** 마지막으로 넣은 때 */
  const putAt = useRef(0);
  useEffect(() => {
    if (!ready) return undefined;
    const put = () => {
      putAt.current = Date.now();
      tune(player, level, withMusic);
    };
    const wait = putAt.current + GAP_MS - Date.now();
    if (wait <= 0) {
      put();
      return undefined;
    }
    const timer = setTimeout(put, wait);
    return () => clearTimeout(timer);
  }, [player, ready, level, withMusic]);
}
