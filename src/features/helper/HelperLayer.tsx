import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { Reveal } from "@/components/Reveal";
import { useBarInsets } from "@/lib/hooks/useKeyboardInset";
import { isReducedMotion } from "@/lib/hooks/useReducedMotion";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import { TAP_MS, tapHand } from "@/model/coach";
import { GooRing, type RingTarget } from "./GooRing";
import { Hand, useHandClock } from "./Hand";
import { seatRect, settle, useHelper, type Aim } from "./helper";
import { SEAT } from "./HelperSeat";
import { JellyBody } from "./JellyBody";
import { useHelperLook } from "./look";
import { ROOT, type Rect } from "./spots";

/** 요소와 고리 사이 */
const PAD = 3;
/** 위쪽에 혹이 설 자리 */
const HEAD = 34;
const EDGE = 26;
/** 기뻐서 한 번 뛰기: 움츠렸다가 올라갔다 내려온다 */
const HOP_MS = 420;
const HOP = [
  withTiming(-0.35, { duration: 110 }),
  withTiming(1, { duration: 150, easing: Easing.out(Easing.quad) }),
  withTiming(0, { duration: 160, easing: Easing.in(Easing.quad) }),
] as const;

/** 혹을 어디에 둘지까지 정한다: 화면 밖으로 나가지 않게 */
function ringOf({ rect, side, fx }: Aim, screen: { w: number; h: number }): RingTarget {
  const w = rect.w + PAD * 2;
  const h = rect.h + PAD * 2;
  // 알약 · 동그란 버튼은 끝까지 둥글게, 카드와 줄은 모서리만
  const r = rect.h <= 50 ? h / 2 : 16 + PAD;
  const box = { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2, w, h, r: Math.min(r, w / 2, h / 2) };
  const want = rect.w > 150 ? rect.x + rect.w * 0.78 : box.x;
  const at = Math.min(screen.w - EDGE, Math.max(EDGE, want));
  return {
    box,
    side: side ?? (rect.y < HEAD + 40 && rect.y + rect.h + HEAD < screen.h ? "bottom" : "top"),
    fx: fx ?? (at - rect.x + PAD) / w,
  };
}

const LIFT = 13;
/** 돌아갈 자리가 아직 놓이지 않았으면 (연습이 끝나며 위 막대에 자리가 생긴다) */
const SEAT_WAIT_MS = 160;

type Point = { x: number; y: number };
/** 혹이 있는 곳: 젤리는 여기로 날아와서 녹고, 여기에서 다시 뭉친다 */
function bumpOf({ box, side, fx }: RingTarget): Point {
  return { x: box.x + (fx - 0.5) * box.w, y: side === "top" ? box.y - box.h / 2 - LIFT : box.y + box.h / 2 + LIFT };
}
const middle = ({ x, y, w, h }: Rect): Point => ({ x: x + w / 2, y: y + h / 2 });

/** 이 창 위의 젤리: 자리에서 날아와 요소를 감싸고, 끝나면 돌아간다 */
export function HelperLayer({ id }: { id: string }) {
  const aim = useHelper((now) => (now.aim?.layer === id ? now.aim : null));
  const ripples = useHelper((now) => now.ripples);
  // 따로 뜬 창에서 가리키는 동안에는 자리로 돌아가지 않는다: 두 곳에 보인다
  const out = useHelper((now) => now.out && id === ROOT && (now.aim == null || now.aim.layer === ROOT));
  // 처음 가리킬 때까지는 아무것도 만들지 않는다. 한 번 만들면 풀리는 모습까지 보이게 남긴다
  const [met, setMet] = useState(false);
  if (!met && (aim || out)) setMet(true);
  if (!met) return null;
  return <Figure root={id === ROOT} aim={aim} out={out} ripples={ripples} />;
}
type FigureProps = { root: boolean; aim: Aim | null; out: boolean; ripples: number };

function Figure({ root, aim, out, ripples }: FigureProps) {
  const { width, height } = useWindowDimensions();
  const { ink, figure, look } = useHelperLook();
  const target = useMemo(() => (aim ? ringOf(aim, { w: width, h: height }) : null), [aim, width, height]);
  const from = useHelper((now) => (root ? now.from : null));
  const cheer = useHelper((now) => now.cheer);
  const asking = useHelper((now) => now.asking);
  /** 요소까지 날아와서 녹았는지. 떠나온 자리가 없으면 바로 녹는다 */
  const [landed, setLanded] = useState(false);
  if (landed !== (target != null && (landed || !from))) setLanded(!landed);
  const ring = landed ? target : null;
  const [flying, setFlying] = useState(false);
  const lastRef = useRef<RingTarget | null>(null);
  const doneRef = useRef<() => void>(() => {});

  const ax = useSharedValue(0);
  const ay = useSharedValue(0);
  const bx = useSharedValue(0);
  const by = useSharedValue(0);
  const go = useSharedValue(1);
  const hop = useSharedValue(0);

  useEffect(() => {
    const land = () => doneRef.current();
    const fly = (a: Point, b: Point, jump: boolean, then: () => void) => {
      if (isReducedMotion()) {
        then();
        return;
      }
      doneRef.current = () => {
        setFlying(false);
        then();
      };
      ax.set(a.x);
      ay.set(a.y);
      bx.set(b.x);
      by.set(b.y);
      go.set(0);
      setFlying(true);
      if (jump) hop.set(withSequence(...HOP));
      const ms = Math.min(460, 260 + Math.hypot(b.x - a.x, b.y - a.y) * 0.35);
      const flight = withTiming(1, { duration: ms, easing: Easing.bezier(0.5, 0, 0.2, 1) }, (finished) => {
        if (finished) scheduleOnRN(land);
      });
      go.set(jump ? withDelay(HOP_MS, flight) : flight);
    };

    const before = lastRef.current;
    lastRef.current = target;
    if (target) {
      const to = bumpOf(target);
      if (!before && from) fly(middle(from), to, false, () => setLanded(true));
      else if (!before) {
        // 자리로 돌아가던 길이면 그만두고 여기서 바로 감싼다
        cancelAnimation(go);
        cancelAnimation(hop);
        doneRef.current = () => {};
        setFlying(false);
      } else {
        // 날아가는 사이에 요소가 움직였으면 (키보드가 올라오면) 그쪽으로 튼다
        bx.set(withTiming(to.x, { duration: 160 }));
        by.set(withTiming(to.y, { duration: 160 }));
      }
      return undefined;
    }
    // 물어보는 창이 놓이는 동안에는 돌아가지 않는다
    if (!out || asking) return undefined;
    const start = before ? bumpOf(before) : from && middle(from);
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const home = (again: boolean) =>
      seatRect((seat) => {
        if (!live) return;
        if (seat && start) fly(start, middle(seat), cheer, settle);
        else if (again && start) timer = setTimeout(() => home(false), SEAT_WAIT_MS);
        else settle();
      });
    home(true);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [target, out, asking, from, cheer, ax, ay, bx, by, go, hop]);

  const body = useAnimatedStyle(() => {
    const p = go.get();
    const h = hop.get();
    const dx = bx.get() - ax.get();
    const dy = by.get() - ay.get();
    // 가는 쪽으로 늘어난다
    const pull = Math.min(0.5, Math.hypot(dx, dy) / 500) * Math.sin(Math.PI * p);
    const turn = Math.atan2(dy, dx);
    const up = Math.max(0, h) * 20;
    const squash = 1 + Math.min(0, h) * 0.9 + Math.max(0, h) * 0.12;
    return {
      transform: [
        { translateX: ax.get() + dx * p - SEAT / 2 },
        { translateY: ay.get() + dy * p - SEAT / 2 - up },
        { rotate: `${turn}rad` },
        { scaleX: 1 + pull },
        { scaleY: 1 - pull * 0.5 },
        { rotate: `${-turn}rad` },
        { scaleX: 2 - squash },
        { scaleY: squash },
      ],
    };
  });

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <GooRing color={ink} figure={figure} look={look} target={ring} ripples={ripples} />
      {ring && aim ? aim.say ? <Say key={aim.spot} aim={aim} ring={ring} /> : aim.label ? <Step text={aim.label} ring={ring} width={width} /> : null : null}
      {ring && aim?.tap ? <Tap key={aim.spot} ring={ring} width={width} height={height} /> : null}
      <Animated.View style={[styles.body, !flying && styles.gone, body]}>
        <JellyBody size={SEAT} color={ink} figure={figure} />
      </Animated.View>
    </View>
  );
}

/** 손이 다 들어가는 길이 */
const REACH = 48;
/** 손이 그 버튼을 눌러 보인다 */
function Tap({ ring, width, height }: { ring: RingTarget; width: number; height: number }) {
  const ms = useHandClock(TAP_MS, 700, 500);
  const { x, y } = ring.box;
  // 화면 아래쪽 끝의 버튼은 옆에서 누른다
  const turn = y + REACH < height ? 0 : x + REACH < width ? -90 : 90;
  const at = { x, y: y + (turn ? 0 : 4) };
  return <Hand ms={ms} moves={tapHand} from={at} to={at} turn={turn} />;
}

/** 몇 번째인지 */
function Step({ text, ring, width }: { text: string; ring: RingTarget; width: number }) {
  const { x, y } = bumpOf(ring);
  const right = x < width - 80;
  return (
    <View style={[styles.step, { top: y - 11 }, right ? { left: x + 22 } : { right: width - x + 22 }]}>
      <Text style={styles.stepText}>{text}</Text>
    </View>
  );
}

const SAY_W = 264;
const SAY_GAP = 10;
/** 설명이 두 줄일 때까지의 높이 */
const SAY_H = 84;

/** 그 기능의 이름과 설명. 캐릭터의 반대쪽에 두고, 자리가 없으면 캐릭터 너머에 둔다 */
function Say({ aim, ring }: { aim: Aim; ring: RingTarget }) {
  const { width, height } = useWindowDimensions();
  const insets = useBarInsets();
  const hush = useHelper((now) => now.hush);
  const { say, label } = aim;
  const { box, side } = ring;
  const top = box.y - box.h / 2 - (side === "top" ? HEAD : 0) - SAY_GAP;
  const bottom = box.y + box.h / 2 + (side === "bottom" ? HEAD : 0) + SAY_GAP;
  const above = top - SAY_H >= insets.top;
  const below = bottom + SAY_H <= height - insets.bottom;
  const under = side === "top" ? below || !above : !above;
  const want = box.x - SAY_W / 2;
  const left = Math.max(10 + insets.left, Math.min(want, width - insets.right - SAY_W - 10));
  if (!say) return null;
  return (
    <View
      style={[
        styles.sayBox,
        { left, alignItems: left > want ? "flex-start" : left < want ? "flex-end" : "center" },
        under ? { top: Math.min(bottom, height - insets.bottom - SAY_H) } : { bottom: height - top },
        hush && styles.gone,
      ]}
    >
      <Reveal from={under ? -6 : 6} ms={180} style={styles.say}>
        <View style={styles.sayHead}>
          <Text style={styles.sayTitle} numberOfLines={1}>
            {t(say.title)}
          </Text>
          {label ? <Text style={styles.sayStep}>{label}</Text> : null}
        </View>
        <Text style={styles.sayNote}>{t(say.note)}</Text>
      </Reveal>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { position: "absolute", left: 0, top: 0, width: SEAT, height: SEAT },
  gone: { opacity: 0 },
  step: { position: "absolute", height: 20, paddingHorizontal: 8, justifyContent: "center", borderRadius: radius.pill, backgroundColor: colors.text },
  sayBox: { position: "absolute", width: SAY_W },
  say: { maxWidth: SAY_W, gap: 2, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, backgroundColor: colors.text, boxShadow: "0px 10px 26px -10px rgba(0,0,0,0.7)" },
  sayHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  sayTitle: { flexShrink: 1, color: colors.bg, fontSize: 14, lineHeight: 20, fontWeight: "700" },
  sayStep: { marginLeft: "auto", color: "rgba(11,11,12,0.6)", fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"] },
  sayNote: { color: "rgba(11,11,12,0.78)", fontSize: 13, lineHeight: 18 },
  stepText: { color: colors.bg, fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
