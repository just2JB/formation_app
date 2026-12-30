import { useCallback, useMemo, useRef, useState } from "react";
import { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { isReducedMotion } from "@/lib/hooks/useReducedMotion";
import { RIDER } from "@/model/ring";
import type { XY } from "@/model/types";

/** 기뻐서 한 번 뛰기: 움츠렸다가 올라갔다 내려온다 */
const HOP_MS = 420;
const HOP = [
  withTiming(-0.35, { duration: 110 }),
  withTiming(1, { duration: 150, easing: Easing.out(Easing.quad) }),
  withTiming(0, { duration: 160, easing: Easing.in(Easing.quad) }),
] as const;
/** 앉을 때와 눌렀을 때: 납작해졌다가 출렁이며 돌아온다 */
const SQUASH = [withTiming(-0.42, { duration: 70, easing: Easing.out(Easing.quad) }), withSpring(0, { mass: 0.5, stiffness: 330, damping: 9 })] as const;
const EASE = Easing.bezier(0.45, 0, 0.15, 1);
const TURN_MS = 160;

/**
 * 캐릭터의 몸이 화면 위를 옮겨 다니는 것. 옮기기만 하고 다시 그리지 않는다.
 * place: 바로 거기에 놓는다 · go: 지금 있는 곳(없으면 from)에서 날아가 앉으면 then · hide: 치운다
 */
export function useFlight() {
  const ax = useSharedValue(0);
  const ay = useSharedValue(0);
  const bx = useSharedValue(0);
  const by = useSharedValue(0);
  const way = useSharedValue(1);
  const hop = useSharedValue(0);
  const [shown, setShown] = useState(false);
  /** 지금 있는 곳. 날아가는 중이면 앉을 곳 */
  const atRef = useRef<XY | null>(null);
  const flyingRef = useRef(false);
  const doneRef = useRef<() => void>(() => {});

  const land = useCallback(() => {
    flyingRef.current = false;
    doneRef.current();
  }, []);
  const moves = useMemo(() => {
    const stop = () => {
      flyingRef.current = false;
      cancelAnimation(way);
    };
    const place = (at: XY) => {
      stop();
      atRef.current = at;
      for (const [value, next] of [[ax, at.x], [bx, at.x], [ay, at.y], [by, at.y]] as const) value.set(next);
      way.set(1);
      setShown(true);
    };
    return {
      place,
      go: (from: XY | null, to: XY, then: () => void, jump = false) => {
        const p = way.get();
        // 뛰었다 가는 것은 날아가는 중에도 지금 보이는 곳에서 한다
        const seen = { x: ax.get() + (bx.get() - ax.get()) * p, y: ay.get() + (by.get() - ay.get()) * p };
        const start = flyingRef.current ? seen : (atRef.current ?? from);
        doneRef.current = then;
        if (!start || isReducedMotion()) {
          place(to);
          then();
          return;
        }
        atRef.current = to;
        // 날아가는 사이에 앉을 곳이 바뀌었으면 그쪽으로 튼다
        if (flyingRef.current && !jump) {
          bx.set(withTiming(to.x, { duration: TURN_MS }));
          by.set(withTiming(to.y, { duration: TURN_MS }));
          return;
        }
        flyingRef.current = true;
        ax.set(start.x);
        ay.set(start.y);
        bx.set(to.x);
        by.set(to.y);
        way.set(0);
        setShown(true);
        const flight = withTiming(1, { duration: Math.min(480, 200 + Math.hypot(to.x - start.x, to.y - start.y) * 0.45), easing: EASE }, (finished) => {
          if (finished) scheduleOnRN(land);
        });
        if (jump) hop.set(withSequence(...HOP));
        way.set(jump ? withDelay(HOP_MS, flight) : flight);
      },
      hide: () => {
        if (!atRef.current) return;
        stop();
        atRef.current = null;
        setShown(false);
      },
      squash: () => {
        if (!isReducedMotion()) hop.set(withSequence(...SQUASH));
      },
    };
  }, [ax, ay, bx, by, way, hop, land]);

  const body = useAnimatedStyle(() => {
    const p = way.get();
    const h = hop.get();
    const dx = bx.get() - ax.get();
    const dy = by.get() - ay.get();
    const far = Math.hypot(dx, dy);
    const mid = Math.sin(Math.PI * p);
    // 가는 쪽으로 늘어난다
    const pull = Math.min(0.4, far / 600) * mid;
    const turn = Math.atan2(dy, dx);
    const tall = 1 + Math.min(0, h) * 0.9 + Math.max(0, h) * 0.12;
    // 살짝 떠올랐다가 앉고, 납작해질 때는 바닥이 뜨지 않게 내려앉는다
    const lift = Math.min(24, far * 0.08) * mid + Math.max(0, h) * 20 - (1 - Math.min(1, tall)) * RIDER * 0.45;
    return {
      transform: [
        { translateX: ax.get() + dx * p - RIDER / 2 },
        { translateY: ay.get() + dy * p - RIDER / 2 - lift },
        { rotate: `${turn}rad` },
        { scaleX: 1 + pull },
        { scaleY: 1 - pull * 0.5 },
        { rotate: `${-turn}rad` },
        { scaleX: 2 - tall },
        { scaleY: tall },
      ],
    };
  });
  return { ...moves, body, shown };
}
