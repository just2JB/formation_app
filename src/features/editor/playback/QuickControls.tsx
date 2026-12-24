import Ionicons from "@expo/vector-icons/Ionicons";
import { memo, useEffect, useRef, useState, type ComponentRef } from "react";
import { Animated, BackHandler, Easing, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { colors, radius } from "@/lib/theme";
import { RATE_MAX, RATE_MIN, clampRate, formatRate, formatTime } from "@/model/formationModel";
import type { LoopRange } from "@/model/loop";
import { ActionPill } from "../ui/ActionPill";
import { Slider } from "../ui/Slider";

/*
 * 재생 줄 옆 빠른 버튼: 누르면 버튼 위에 말풍선이 뜬다 (웹 QuickControls.jsx · VolumeControl.jsx).
 * pill: 폰 세로 재생 모드의 무대 아래 줄에 놓는 모양 (인원 · 무대 설정과 같은 알약).
 * 한 번에 하나만 열리고, 바깥을 누르면 닫힌다 (누름은 막지 않는다).
 *
 * 말풍선은 버튼 안이 아니라 화면 맨 위 칸에 그린다: 안드로이드는 부모 칸 밖으로 나간 부분을 누를 수 없다.
 * 바깥 누름은 편집 화면이 누름이 시작될 때 알려 준다 (DancerMenu 와 같은 방식).
 */

export type QuickKind = "loop" | "rate" | "volume";
/** 누른 버튼의 자리 (pageX · pageY 기준) */
export type QuickAnchor = { left: number; top: number; width: number };
export type QuickState = { kind: QuickKind; anchor: QuickAnchor } | null;
type OnOpen = (kind: QuickKind, anchor: QuickAnchor) => void;

/** 재생 줄 배속 버튼 한 번에 바뀌는 양 */
const RATE_QUICK_STEP = 0.05;
/** 이 안에 두 번 누르면 음소거 (웹 dblclick) */
const DOUBLE_TAP_MS = 320;

function useAnchor(kind: QuickKind, onOpen: OnOpen) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const open = () => ref.current?.measure((_x, _y, width, _h, left, top) => onOpen(kind, { left, top, width }));
  return { ref, open };
}

/** 구간 반복 버튼 */
export const LoopQuickButton = memo(function LoopQuickButton({ on, onOpen, pill }: { on: boolean; onOpen: OnOpen; pill?: boolean }) {
  const { ref, open } = useAnchor("loop", onOpen);
  const a11y = `구간 반복 (${on ? "켜짐" : "꺼짐"})`;
  if (pill) return <ActionPill ref={ref} icon="repeat" label="구간 반복" on={on} tone={colors.loop} onPress={open} accessibilityLabel={a11y} />;
  return (
    <Pressable
      ref={ref}
      style={[styles.quick, on && styles.quickLoopOn]}
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={a11y}
    >
      <Ionicons name="repeat" size={16} color={on ? colors.loop : colors.textSub} />
    </Pressable>
  );
});

/** 배속 버튼 */
export const RateQuickButton = memo(function RateQuickButton({ rate, onOpen, pill }: { rate: number; onOpen: OnOpen; pill?: boolean }) {
  const { ref, open } = useAnchor("rate", onOpen);
  const a11y = `배속 ${formatRate(rate)}`;
  if (pill) return <ActionPill ref={ref} icon="speedometer-outline" label={a11y} on={rate !== 1} onPress={open} />;
  return (
    <Pressable
      ref={ref}
      style={[styles.quick, rate !== 1 && styles.quickOn]}
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={a11y}
    >
      <Text style={[styles.quickText, rate !== 1 && { color: colors.text }]}>{formatRate(rate)}</Text>
    </Pressable>
  );
});

/** 시작 카운트 버튼: 누르면 작은 창 (웹 .fmPlayer__quick) */
export const CountInButton = memo(function CountInButton({
  text,
  on,
  onOpen,
  pill,
}: {
  text: string;
  on: boolean;
  onOpen: (anchor: QuickAnchor) => void;
  pill?: boolean;
}) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const open = () => ref.current?.measure((_x, _y, width, _h, left, top) => onOpen({ left, top, width }));
  const a11y = `시작 카운트 설정 (${text})`;
  if (pill) {
    return <ActionPill ref={ref} icon="stopwatch-outline" label={on ? `카운트 ${text}` : "시작 카운트"} on={on} onPress={open} accessibilityLabel={a11y} />;
  }
  return (
    <Pressable
      ref={ref}
      style={[styles.quick, styles.countIn, on && styles.quickOn]}
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={a11y}
    >
      <Ionicons name="stopwatch-outline" size={16} color={on ? colors.text : colors.textSub} />
      {on ? <Text style={[styles.quickText, { color: colors.text }]}>{text}</Text> : null}
    </Pressable>
  );
});

/** 볼륨 버튼: 누르면 슬라이더, 두 번 누르면 음소거 */
export const VolumeButton = memo(function VolumeButton({
  volume,
  onVolume,
  onOpen,
  size,
  iconSize,
}: {
  volume: number;
  onVolume: (next: number) => void;
  onOpen: OnOpen;
  size: number;
  iconSize: number;
}) {
  const { ref, open } = useAnchor("volume", onOpen);
  const last = useRef(1);
  if (volume > 0) last.current = volume;
  const tappedAt = useRef(0);
  const press = () => {
    open();
    const now = Date.now();
    if (now - tappedAt.current < DOUBLE_TAP_MS) {
      tappedAt.current = 0;
      onVolume(volume > 0 ? 0 : last.current);
    } else tappedAt.current = now;
  };
  return (
    <Pressable
      ref={ref}
      style={[styles.side, { width: size, height: size }]}
      onPress={press}
      accessibilityRole="button"
      accessibilityLabel={`볼륨 ${Math.round(volume * 100)}`}
      accessibilityHint="두 번 누르면 음소거"
    >
      <Ionicons
        name={volume <= 0 ? "volume-mute-outline" : volume < 0.5 ? "volume-low-outline" : "volume-high-outline"}
        size={iconSize}
        color={colors.text}
      />
    </Pressable>
  );
});

type PopoverProps = {
  state: NonNullable<QuickState>;
  onClose: () => void;
  loop: LoopRange;
  onLoopPoint: (which: "start" | "end") => void;
  onLoopToggle: (on: boolean) => void;
  onLoopClear: () => void;
  rate: number;
  onRate: (next: number) => void;
  volume: number;
  onVolume: (next: number) => void;
};

const EDGE = 8;
const TAIL = 6;

/** 버튼 위 말풍선. 부모는 화면(헤더 아래)을 채우는 칸이어야 한다 */
export const QuickPopover = memo(function QuickPopover({
  state,
  onClose,
  loop,
  onLoopPoint,
  onLoopToggle,
  onLoopClear,
  rate,
  onRate,
  volume,
  onVolume,
}: PopoverProps) {
  const { kind, anchor } = state;
  const layerRef = useRef<ComponentRef<typeof View>>(null);
  const [root, setRoot] = useState<{ left: number; top: number; w: number; h: number } | null>(null);
  const [popW, setPopW] = useState(0);
  // 화면을 돌리면 버튼 자리가 달라지므로 닫는다
  const onLayer = () =>
    layerRef.current?.measure((_x, _y, w, h, left, top) => {
      if (root && (Math.abs(root.w - w) > 1 || Math.abs(root.h - h) > 1)) onClose();
      else setRoot({ left, top, w, h });
    });

  useEffect(() => {
    if (Platform.OS === "web") {
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") onClose();
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    }
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const ready = root != null && popW > 0;
  const [pop] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!ready) return undefined;
    const run = Animated.timing(pop, {
      toValue: 1,
      duration: 140,
      easing: Easing.out(Easing.ease),
      useNativeDriver: Platform.OS !== "web",
    });
    run.start();
    return () => run.stop();
  }, [ready, pop]);

  const center = anchor.left - (root?.left ?? 0) + anchor.width / 2;
  // 볼륨은 버튼 가운데 위, 배속 · 반복은 버튼 왼쪽 끝에서 6px 왼쪽부터. 화면 밖으로는 나가지 않게
  const wanted = kind === "volume" ? center - popW / 2 : center - anchor.width / 2 - 6;
  const left = Math.max(EDGE, Math.min(wanted, (root?.w ?? 0) - popW - EDGE));
  const bottom = root ? root.h - (anchor.top - root.top) + (kind === "volume" ? 8 : 10) : 0;
  const tail = Math.max(14, Math.min(center - left - TAIL, popW - 14 - TAIL * 2));

  const loopReady = loop.start != null && loop.end != null;
  const loopOn = loop.on && loopReady;

  return (
    <View ref={layerRef} style={styles.layer} onLayout={onLayer} collapsable={false}>
      <Animated.View
        style={[styles.pop, kind === "volume" && styles.popVolume, { left, bottom, opacity: pop }]}
        onLayout={(e) => setPopW(e.nativeEvent.layout.width)}
        accessibilityLabel={kind === "volume" ? "볼륨" : kind === "rate" ? "배속" : "구간 반복"}
      >
        {kind === "volume" ? (
          <>
            <Slider style={{ flex: 1 }} value={volume} onChange={onVolume} label="음악 볼륨" />
            <Text style={styles.volumeValue}>{Math.round(volume * 100)}</Text>
          </>
        ) : null}

        {kind === "loop" ? (
          <>
            <PopButton small="시작" text={loop.start != null ? formatTime(loop.start) : "—"} onPress={() => onLoopPoint("start")} />
            <PopButton small="끝" text={loop.end != null ? formatTime(loop.end) : "—"} onPress={() => onLoopPoint("end")} />
            <PopButton
              text={loopOn ? "켜짐" : "꺼짐"}
              style={loopOn ? styles.quickLoopOn : undefined}
              color={loopOn ? colors.loop : colors.textSub}
              disabled={!loopReady}
              onPress={() => onLoopToggle(!loop.on)}
            />
            <PopIcon icon="trash-outline" label="구간 지우기" disabled={loop.start == null && loop.end == null} onPress={onLoopClear} />
          </>
        ) : null}

        {kind === "rate" ? (
          <>
            <PopIcon icon="chevron-back" label="느리게" disabled={rate <= RATE_MIN} onPress={() => onRate(clampRate(rate - RATE_QUICK_STEP))} />
            <PopButton text={formatRate(rate)} label={`지금 ${formatRate(rate)}, 눌러서 1배속`} onPress={() => onRate(1)} />
            <PopIcon icon="chevron-forward" label="빠르게" disabled={rate >= RATE_MAX} onPress={() => onRate(clampRate(rate + RATE_QUICK_STEP))} />
          </>
        ) : null}

        <View style={[styles.tail, { left: tail }]} />
      </Animated.View>
    </View>
  );
});

function PopButton({
  text,
  small,
  label,
  color = colors.text,
  disabled = false,
  style,
  onPress,
}: {
  text: string;
  small?: string;
  label?: string;
  color?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.popBtn, pressed && styles.popBtnPressed, style, disabled && styles.off]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {small ? <Text style={styles.popSmall}>{small}</Text> : null}
      <Text style={[styles.popText, { color }]}>{text}</Text>
    </Pressable>
  );
}

function PopIcon({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.popIcon, disabled && styles.off]}
      disabled={disabled}
      hitSlop={{ top: 7, bottom: 7, left: 3, right: 3 }}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={16} color={colors.textSub} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 21-landscape.css .fmPlayer__quick
  quick: {
    minWidth: 34,
    height: 34,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  countIn: { flexDirection: "row", gap: 3 },
  quickOn: { borderColor: "transparent", backgroundColor: "rgba(236,236,238,0.14)" },
  quickLoopOn: { borderColor: "transparent", backgroundColor: "rgba(56,189,248,0.18)" },
  quickText: { color: colors.textSub, fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"] },
  side: { borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },

  layer: { ...StyleSheet.absoluteFill, zIndex: 50, pointerEvents: "box-none" },
  // .fmLoopPop · .fmVol__pop: 둥근 알약, 틀 없이 가볍게
  pop: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    boxShadow: "0 10px 30px -8px rgba(0,0,0,0.45), 0 0 0 1px rgba(242,242,243,0.08)",
  },
  popVolume: { width: 232, gap: 12, paddingVertical: 8, paddingHorizontal: 18 },
  // 꼬리: 누른 버튼을 가리킨다
  tail: {
    position: "absolute",
    top: "100%",
    borderLeftWidth: TAIL,
    borderRightWidth: TAIL,
    borderTopWidth: TAIL,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: colors.surface,
  },
  popBtn: {
    minWidth: 52,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
  },
  popBtnPressed: { backgroundColor: "rgba(236,236,238,0.08)" },
  popText: { fontSize: 13, lineHeight: 16, fontWeight: "700", fontVariant: ["tabular-nums"] },
  popSmall: { color: colors.textSub, fontSize: 10, lineHeight: 12, fontWeight: "500" },
  popIcon: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  off: { opacity: 0.4 },
  volumeValue: {
    minWidth: 28,
    textAlign: "right",
    color: colors.textSub,
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
});
