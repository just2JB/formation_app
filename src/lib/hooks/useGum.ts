import { useEffect, useRef, useState } from "react";
import { Animated, Platform } from "react-native";
import { springTiming } from "@/lib/motion/spring";
import { useEvent } from "./useEvent";
import { isReducedMotion } from "./useReducedMotion";

/** 표시가 놓이는 자리의 양 끝 (px) */
export type Spot = { start: number; end: number };

const useNativeDriver = Platform.OS !== "web";
const LEAD = springTiming({ hz: 2.4, over: 0.05 });
const TAIL_HZ = 2.6;
/** 뒤쪽 끝이 붙어 있다가 떨어지기까지 (초) */
const STUCK = 0.09;

const slide = (edge: Animated.Value, toValue: number, timing: typeof LEAD) => Animated.timing(edge, { toValue, ...timing, useNativeDriver });

/**
 * 떡처럼 늘어나며 자리를 옮기는 표시의 양 끝. 가는 쪽 끝이 먼저 나가고, 뒤쪽 끝은 잠깐 붙어 있다가 딸려 와 살짝 찌그러진다.
 * spots: 자리들. 배열이 바뀌면(돌리기 · 글자 폭) 움직이지 않고 새 자리에 놓는다.
 * squeeze: 멈출 때 찌그러지는 길이. from: 처음 그릴 때 여기에서 index 로 움직인다
 */
export function useGum(spots: Spot[], index: number, squeeze: number, from = index) {
  const [start] = useState(() => new Animated.Value(spots[from].start));
  const [end] = useState(() => new Animated.Value(spots[from].end));
  const nowRef = useRef({ spots, index: from });

  /** 화면이 바뀌기를 기다리지 않고 누르자마자 움직일 때 */
  const go = useEvent((to: number) => {
    const last = nowRef.current;
    if (last.spots === spots && last.index === to) return;
    nowRef.current = { spots, index: to };
    const next = spots[to];
    if (last.spots !== spots || isReducedMotion()) {
      start.setValue(next.start);
      end.setValue(next.end);
      return;
    }
    const now = spots[last.index];
    const [lead, tail, front, back, far] =
      next.start > now.start
        ? [end, start, next.end, next.start, next.start - now.start]
        : [start, end, next.start, next.end, now.end - next.end];
    // 멀리 갈수록 많이 지나치면 찌그러지다 못해 뒤집힌다: 지나치는 길이를 늘 같게
    const over = Math.min(0.3, squeeze / Math.max(1, far));
    Animated.parallel([slide(lead, front, LEAD), slide(tail, back, springTiming({ hz: TAIL_HZ, over }, STUCK))]).start();
  });
  useEffect(() => go(index), [go, index, spots]);

  return { start, end, go };
}
