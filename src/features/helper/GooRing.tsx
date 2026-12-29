import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet } from "react-native";
import Animated, { useAnimatedProps, useAnimatedStyle, useDerivedValue, useFrameCallback, useSharedValue, type FrameInfo, type SharedValue } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { isReducedMotion } from "@/lib/hooks/useReducedMotion";
import { colors } from "@/lib/theme";
import {
  GOO_RIDER,
  GOO_ROOM,
  GOO_START,
  TAPE_R,
  gooEyes,
  gooPath,
  gooRider,
  gooStep,
  gooTrim,
  hasTrim,
  rimAt,
  type GooBox,
  type GooLook,
  type GooOrder,
  type GooState,
} from "@/model/goo";
import { JellyBody } from "./JellyBody";
import type { HelperFigure } from "./look";

const Shape = Animated.createAnimatedComponent(Path);

/** 감쌀 테두리와 눈이 있는 혹의 자리 */
export type RingTarget = { box: GooBox; side: "top" | "bottom"; fx: number; pull: number };

type Props = {
  color: string;
  figure: HelperFigure;
  look: GooLook;
  /** 없으면 풀린다 */
  target: RingTarget | null;
  /** 바뀔 때마다 물결친다 */
  ripples: number;
};

const NONE: GooBox = { x: 0, y: 0, w: 0, h: 0, r: 0 };
const IDLE: GooOrder = { no: 0, job: 0, wave: 0, kind: "hide", box: NONE, at: 0, pull: 0, still: false };

/** 덧그리는 선의 굵기 · 색 (없으면 젤리 색) · 짙기 */
export const TRIM: Partial<Record<GooLook, { width: number; color?: string; opacity?: number }>> = {
  echo: { width: 2, opacity: 0.5 },
  stitch: { width: 2, color: "#ffffff" },
  bulbs: { width: 6, color: "#fff1c9" },
};
/** 이 모습으로 감쌀 테두리 */
export const boxFor = (box: GooBox, look: GooLook): GooBox => (look === "tape" ? { ...box, r: Math.min(box.r, TAPE_R) } : box);

/**
 * 녹아서 요소의 테두리를 감싼 젤리. 다음 요소로는 고리인 채로 옮겨 간다.
 * 모양은 화면을 그리는 쪽이 프레임마다 만들고(model/goo.js), 다 멎으면 계산도 멈춘다.
 */
export function GooRing({ color, figure, look, target, ripples }: Props) {
  const order = useSharedValue<GooOrder>(IDLE);
  const goo = useSharedValue<GooState>(GOO_START);
  const noRef = useRef(0);
  /** 그림 칸: 옮겨 가는 동안 앞뒤 요소가 모두 들어가는 크기 */
  const [room, setRoom] = useState({ w: 0, h: 0 });
  if (target && (target.box.w > room.w || target.box.h > room.h)) {
    setRoom({ w: Math.max(room.w, target.box.w), h: Math.max(room.h, target.box.h) });
  }

  const stopRef = useRef<(no: number) => void>(() => {});
  const rest = useCallback((no: number) => stopRef.current(no), []);
  const onFrame = useCallback(
    ({ timeSincePreviousFrame }: FrameInfo) => {
      "worklet";
      const before = goo.get();
      const next = gooStep(before, order.get(), timeSincePreviousFrame ?? 16);
      if (next !== before) goo.set(next);
      if (!next.live) scheduleOnRN(rest, next.no);
    },
    [goo, order, rest],
  );
  const frames = useFrameCallback(onFrame, false);

  const lastRef = useRef(IDLE);
  const tell = useCallback(
    (next: Partial<GooOrder>) => {
      noRef.current += 1;
      lastRef.current = { ...lastRef.current, ...next, no: noRef.current, still: isReducedMotion() };
      order.set(lastRef.current);
      frames.setActive(true);
    },
    [frames, order],
  );
  const work = useCallback(
    (next: Pick<GooOrder, "kind"> & Partial<GooOrder>) => tell({ ...next, job: lastRef.current.job + 1 }),
    [tell],
  );
  useEffect(() => {
    // 멎었다는 알림이 오는 사이에 새 일을 시켰으면 멈추지 않는다
    stopRef.current = (no) => {
      if (no === noRef.current) frames.setActive(false);
    };
  }, [frames]);

  useEffect(() => {
    if (!target) {
      if (lastRef.current.kind === "wrap") work({ kind: "out" });
      return;
    }
    const { side, fx, pull } = target;
    const box = boxFor(target.box, look);
    work({ kind: "wrap", box, at: rimAt(box, side, fx), pull });
  }, [target, look, work]);
  const seenRef = useRef(ripples);
  useEffect(() => {
    if (ripples === seenRef.current) return;
    seenRef.current = ripples;
    if (lastRef.current.kind === "wrap") tell({ wave: ripples });
  }, [ripples, tell]);

  // 푸딩은 혹이 되고, 다른 캐릭터는 제 모습으로 올라앉는다
  const ridden = figure !== "pudding";
  const ring = useDerivedValue(() => gooPath(goo.get(), look, ridden));
  const eyes = useDerivedValue(() => gooEyes(goo.get()));
  const ringProps = useAnimatedProps(() => ({ d: ring.get() }));
  const eyesProps = useAnimatedProps(() => ({ d: eyes.get() }));
  const place = useAnimatedStyle(() => {
    const { on, p } = goo.get();
    return { opacity: on ? 1 : 0, transform: [{ translateX: p[0] }, { translateY: p[1] }] };
  });

  const rider = useAnimatedStyle(() => {
    const [x, y, sx, sy] = gooRider(goo.get(), look);
    return { transform: [{ translateX: x }, { translateY: y }, { scaleX: sx }, { scaleY: sy }] };
  });

  const w = room.w + GOO_ROOM * 2;
  const h = room.h + GOO_ROOM * 2;
  return (
    <Animated.View pointerEvents="none" style={[styles.box, { left: -w / 2, top: -h / 2, width: w, height: h }, place]}>
      <Svg width={w} height={h} viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`}>
        <Shape animatedProps={ringProps} fill={color} fillRule="evenodd" />
        {hasTrim(look) ? <Trim goo={goo} look={look} color={color} /> : null}
        {ridden ? null : <Shape animatedProps={eyesProps} stroke={colors.surface} strokeWidth={4} strokeLinecap="round" fill="none" />}
      </Svg>
      {ridden ? (
        <Animated.View style={[styles.rider, { left: (w - GOO_RIDER) / 2, top: (h - GOO_RIDER) / 2 }, rider]}>
          <JellyBody size={GOO_RIDER} color={color} figure={figure} />
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}

function Trim({ goo, look, color }: { goo: SharedValue<GooState>; look: GooLook; color: string }) {
  const trim = useDerivedValue(() => gooTrim(goo.get(), look));
  const props = useAnimatedProps(() => ({ d: trim.get() }));
  const pen = TRIM[look];
  return <Shape animatedProps={props} stroke={pen?.color ?? color} strokeWidth={pen?.width} strokeOpacity={pen?.opacity} strokeLinecap="round" strokeLinejoin="round" fill="none" />;
}

const styles = StyleSheet.create({
  box: { position: "absolute" },
  rider: { position: "absolute", width: GOO_RIDER, height: GOO_RIDER },
});
