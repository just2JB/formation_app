import { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { Reveal } from "@/components/Reveal";
import { useBarInsets } from "@/lib/hooks/useKeyboardInset";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import { TAP_MS, tapHand } from "@/model/coach";
import { RIDER, riderAt } from "@/model/ring";
import type { XY } from "@/model/types";
import { Hand, useHandClock } from "./Hand";
import { seatRect, settle, useHelper, type Aim } from "./helper";
import { JellyBody } from "./JellyBody";
import { useHelperLook } from "./look";
import { Ring, type RingTarget } from "./Ring";
import { ROOT, type Rect } from "./spots";
import { useFlight } from "./useFlight";

/** 요소와 테두리 사이 */
const PAD = 4;
/** 위쪽에 캐릭터가 앉을 자리 */
const HEAD = 36;
const EDGE = 26;

/** 캐릭터를 어디에 앉힐지까지 정한다: 화면 밖으로 나가지 않게 */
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
const seatOn = ({ box, side, fx }: RingTarget): XY => riderAt(box, side, fx);
const middle = ({ x, y, w, h }: Rect): XY => ({ x: x + w / 2, y: y + h / 2 });

/** 돌아갈 자리가 아직 없으면 (화면이 바뀌는 중이면) 한 번만 이만큼 기다린다 */
const SEAT_WAIT_MS = 160;

/** 이 창 위의 도우미: 자리에서 날아와 요소 위에 앉고, 끝나면 돌아간다 */
export function HelperLayer({ id }: { id: string }) {
  const aim = useHelper((now) => (now.aim?.layer === id ? now.aim : null));
  // 따로 뜬 창에서 가리키는 동안에는 자리로 돌아가지 않는다: 두 곳에 보인다
  const out = useHelper((now) => now.out && !now.asking && id === ROOT && (now.aim == null || now.aim.layer === ROOT));
  // 처음 가리킬 때까지는 아무것도 만들지 않는다. 한 번 만들면 사라지는 모습까지 보이게 남긴다
  const [met, setMet] = useState(false);
  if (!met && (aim || out)) setMet(true);
  if (!met) return null;
  return <Figure root={id === ROOT} aim={aim} out={out} />;
}
type FigureProps = { root: boolean; aim: Aim | null; out: boolean };

function Figure({ root, aim, out }: FigureProps) {
  const { width, height } = useWindowDimensions();
  const { ink, figure, look } = useHelperLook();
  const target = useMemo(() => (aim ? ringOf(aim, { w: width, h: height }) : null), [aim, width, height]);
  const from = useHelper((now) => (root ? now.from : null));
  const back = useHelper((now) => now.back);
  const cheer = useHelper((now) => now.cheer);
  const ripples = useHelper((now) => now.ripples);
  /** 다 날아와서 앉은 곳. 앉아야 테두리와 설명이 나온다 */
  const [sat, setSat] = useState<RingTarget | null>(null);
  const ring = target && sat === target ? target : null;
  const { body, shown, place, go, hide, squash } = useFlight();
  const goalRef = useRef<RingTarget | null>(null);

  useEffect(() => {
    if (target) {
      if (goalRef.current === target) return undefined;
      goalRef.current = target;
      go(from && middle(from), seatOn(target), () => {
        setSat(target);
        squash();
      });
      return undefined;
    }
    goalRef.current = null;
    if (!out) {
      hide();
      return undefined;
    }
    if (!back) {
      // 가리킬 것을 찾는 동안 떠나온 자리에서 기다린다
      if (from) place(middle(from));
      return undefined;
    }
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const home = (again: boolean) =>
      seatRect((seat) => {
        if (!live) return;
        if (seat) go(from && middle(from), middle(seat), settle, cheer);
        else if (again) timer = setTimeout(() => home(false), SEAT_WAIT_MS);
        else settle();
      });
    home(true);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [target, out, back, from, cheer, go, place, hide, squash]);
  useEffect(() => {
    if (ripples) squash();
  }, [ripples, squash]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Ring color={ink} look={look} target={ring} />
      {ring && aim ? aim.say ? <Say key={aim.spot} aim={aim} ring={ring} /> : aim.label ? <Step text={aim.label} ring={ring} width={width} /> : null : null}
      {ring && aim?.tap ? <Tap key={aim.spot} ring={ring} width={width} height={height} /> : null}
      <Animated.View style={[styles.body, !shown && styles.gone, body]}>
        <JellyBody size={RIDER} color={ink} figure={figure} />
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
  const { x, y } = seatOn(ring);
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
  body: { position: "absolute", left: 0, top: 0, width: RIDER, height: RIDER },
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
