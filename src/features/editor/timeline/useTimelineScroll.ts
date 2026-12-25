import { useEffect, useRef, type ComponentRef } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollView } from "react-native";
import type { Ticker } from "@/model/ticker";
import { useTimelineWheel } from "../ui/pointerInput";

/** 재생 중 스크롤을 옮기는 가장 짧은 거리와 사이: 프레임마다 네이티브를 부르지 않는다 */
const FOLLOW_PX = 2;
const FOLLOW_MS = 32;

type Options = {
  time: Ticker;
  playing: boolean;
  endMs: number;
  pxPerMs: number;
  /** 보이는 폭 (px). 아직 재지 못했으면 0 */
  width: number;
  /** 카드를 옮기거나 길이를 끄는 동안에는 스크롤을 그대로 둔다 */
  frozen: boolean;
  onSeek: (ms: number) => void;
  zoomBy: (factor: number) => void;
};

/**
 * 타임라인의 스크롤 = 재생 위치 (가운데 선이 지금). 시간이 흐르면 스크롤을 맞추고, 밀면 onSeek 으로 알린다.
 * scroll 은 ScrollView 에 펼친다.
 */
export function useTimelineScroll({ time, playing, endMs, pxPerMs, width, frozen, onSeek, zoomBy }: Options) {
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  /** 손으로 밀고 있다 (손을 뗀 뒤 미끄러지는 동안까지) */
  const byHandRef = useRef(false);
  /** 마지막으로 맞춘 자리와 그때 */
  const followedRef = useRef({ x: -999, at: 0 });
  const seekTo = (x: number) => onSeek(Math.min(endMs, Math.max(0, x / pxPerMs)));

  useTimelineWheel(scrollRef, { zoomBy, scrollTo: seekTo });

  useEffect(() => {
    if (frozen || width <= 0) return undefined;
    const follow = () => {
      if (byHandRef.current) return;
      const x = Math.max(0, time.get() * pxPerMs);
      if (Math.abs(x - followedRef.current.x) < FOLLOW_PX) return;
      const at = Date.now();
      if (playing && at - followedRef.current.at < FOLLOW_MS) return;
      followedRef.current = { x, at };
      scrollRef.current?.scrollTo({ x, animated: false });
    };
    follow();
    return time.subscribe(follow);
  }, [time, width, pxPerMs, playing, frozen]);

  const take = () => {
    byHandRef.current = true;
  };
  const release = () => {
    byHandRef.current = false;
  };
  return {
    scrollRef,
    scroll: {
      onScrollBeginDrag: take,
      onScrollEndDrag: release,
      onMomentumScrollBegin: take,
      onMomentumScrollEnd: release,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        if (!byHandRef.current) return;
        const { x } = e.nativeEvent.contentOffset;
        followedRef.current.x = x;
        seekTo(x);
      },
    },
  };
}
