import { useVideoPlayer, type VideoPlayer, type VideoSource } from "expo-video";
import { useCallback, useEffect, useState } from "react";
import { Platform } from "react-native";

/** 안드로이드는 그릴 면보다 해독이 먼저 시작되면 (화면을 막 열거나 돌렸을 때) 끝까지 검게 나올 수 있어, 면이 생긴 뒤에 연다 */
const LATE_OPEN = Platform.OS === "android";

/**
 * 기기에 있는 파일 하나를 트는 재생기. drawn: 영상처럼 화면에 그리는 파일이면 onPlaced 를 VideoPicture 에 넘긴다.
 * source 가 객체면 다시 그려도 같은 객체여야 한다
 */
export function useVideoFile(source: VideoSource, drawn: boolean, setup: (player: VideoPlayer) => void) {
  const late = LATE_OPEN && drawn;
  const player = useVideoPlayer(late ? null : source, setup);
  const [placed, setPlaced] = useState(!late);
  const onPlaced = useCallback(() => setPlaced(true), []);
  useEffect(() => {
    if (!late || !placed) return undefined;
    // 자리를 잡고 한 번 그려져야 영상을 그릴 면이 생긴다
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        player.replaceAsync(source).catch(() => {});
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [late, placed, player, source]);
  return { player, onPlaced };
}
