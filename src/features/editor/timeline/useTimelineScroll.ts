import { useCallback, useEffect, useRef, useState } from "react";
import { PixelRatio, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView } from "react-native";
import { scrollTo, useAnimatedRef, useFrameCallback, useSharedValue, type FrameInfo } from "react-native-reanimated";
import { useLatest } from "@/lib/hooks/useLatest";
import { GLIDE_START, createGlideSignals, glideStep, type GlideSignal, type GlideState } from "@/model/glide";
import type { Ticker } from "@/model/ticker";
import { useTimelineWheel } from "../ui/pointerInput";

/** 멈춰 있을 때 스크롤을 옮기는 가장 짧은 거리 */
const FOLLOW_PX = 2;
/** 아직 맞춘 적이 없는 자리 */
const NOWHERE = -999;

type Options = {
  time: Ticker;
  playing: boolean;
  /** 배속 */
  rate: number;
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
 * 재생하는 동안에는 화면을 그리는 쪽이 프레임마다 옮기고, 여기서는 가끔만 자리와 빠르기를 알린다 (model/glide.js).
 * scroll 은 ScrollView 에 펼친다.
 */
export function useTimelineScroll({ time, playing, rate, endMs, pxPerMs, width, frozen, onSeek, zoomBy }: Options) {
  const scrollRef = useAnimatedRef<ScrollView>();
  /** 손으로 밀고 있다 (손을 뗀 뒤 미끄러지는 동안까지) */
  const byHandRef = useRef(false);
  /** 멈춰 있을 때 마지막으로 맞춘 자리 */
  const followedRef = useRef(NOWHERE);
  const rateRef = useLatest(rate);
  const seekTo = (x: number) => onSeek(Math.min(endMs, Math.max(0, x / pxPerMs)));

  useTimelineWheel(scrollRef, { zoomBy, scrollTo: seekTo });

  const [signals] = useState(createGlideSignals);
  /** 마지막 알림. 알리기 전이거나 손으로 미는 동안에는 없다 */
  const signal = useSharedValue<GlideSignal | null>(null);
  const glide = useSharedValue<GlideState>(GLIDE_START);
  const shownX = useSharedValue(NOWHERE);
  const density = PixelRatio.get();
  const onFrame = useCallback(
    ({ timeSincePreviousFrame }: FrameInfo) => {
      "worklet";
      const heard = signal.get();
      if (!heard) return;
      const before = glide.get();
      const next = glideStep(before, heard, timeSincePreviousFrame ?? 0, endMs);
      glide.set(next);
      // 화면의 한 점보다 적게 움직였으면 부르지 않는다
      const x = Math.round(next.at * pxPerMs * density) / density;
      if (x === shownX.get() && next.turn === before.turn) return;
      shownX.set(x);
      scrollTo(scrollRef, x, 0, false);
    },
    [density, endMs, glide, pxPerMs, scrollRef, shownX, signal],
  );
  const frames = useFrameCallback(onFrame, false);

  /** 멈춰 있을 때 스크롤을 지금에 맞춘다 */
  const follow = useCallback(() => {
    if (byHandRef.current) return;
    const x = Math.max(0, time.get() * pxPerMs);
    if (Math.abs(x - followedRef.current) < FOLLOW_PX) return;
    followedRef.current = x;
    scrollRef.current?.scrollTo({ x, animated: false });
  }, [time, pxPerMs, scrollRef]);

  useEffect(() => {
    if (frozen || width <= 0) return undefined;
    if (!playing) {
      follow();
      return time.subscribe(follow);
    }
    const tell = () => {
      if (byHandRef.current) return;
      const next = signals.next(time.get(), rateRef.current, performance.now());
      if (next) signal.set(next);
    };
    signals.reset();
    tell();
    frames.setActive(true);
    const stop = time.subscribe(tell);
    return () => {
      stop();
      frames.setActive(false);
      signal.set(null);
      followedRef.current = NOWHERE;
    };
  }, [time, width, follow, playing, frozen, frames, rateRef, signal, signals]);

  const take = () => {
    byHandRef.current = true;
    signal.set(null);
  };
  const release = () => {
    byHandRef.current = false;
    signals.reset();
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
        followedRef.current = x;
        seekTo(x);
      },
      // 안드로이드는 스크롤 명령을 새 폭보다 먼저 실행해서, 화면을 돌리거나 끝에서 확대하면 예전 폭의 끝에 멈춘다
      onContentSizeChange: () => {
        if (playing || frozen || width <= 0) return;
        followedRef.current = NOWHERE;
        follow();
      },
    },
  };
}
