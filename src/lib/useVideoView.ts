import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_VIDEO_VIEW, cleanVideoView } from "@/model/stageVideo";

export type VideoSide = "top" | "bottom" | "left" | "right";
export type VideoSplit = { side: VideoSide; ratio: number };
/** 영상 보는 방법: 떠 있는 창의 자리 · 크기와 나눠 보기 방향 · 비율. 이 기기에서 모든 대형이 같이 쓴다 */
export type VideoView = {
  mode: "float" | "split";
  x: number;
  y: number;
  size: number;
  tall: VideoSplit;
  wide: VideoSplit;
};

const KEY = "yeogi.local.videoView.v1";
let cached: VideoView | null = null;

/** [값, 바꾸기]. 끄는 동안에는 save=false 로 화면만 바꾸고 손을 떼면 남긴다 */
export function useVideoView(): [VideoView, (next: VideoView, save?: boolean) => void] {
  const [view, setState] = useState<VideoView>(() => cached ?? (DEFAULT_VIDEO_VIEW as VideoView));
  const touched = useRef(false);

  useEffect(() => {
    if (cached) return;
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (touched.current || !raw) return;
        cached = cleanVideoView(JSON.parse(raw)) as VideoView;
        setState(cached);
      })
      .catch(() => {});
  }, []);

  const change = useCallback((next: VideoView, save = true) => {
    touched.current = true;
    setState(next);
    if (!save) return;
    cached = next;
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  return [view, change];
}
