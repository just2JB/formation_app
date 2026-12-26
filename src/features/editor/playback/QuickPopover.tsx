import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Animated, BackHandler, Platform, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Slider } from "@/components/Slider";
import { useAppear } from "@/lib/hooks/useAppear";
import { colors, radius } from "@/lib/theme";
import { RATE_MAX, RATE_MIN, clampRate, formatRate, formatTime } from "@/model/formationModel";
import { k, t, type Words } from "@/model/i18n";
import type { QuickAnchor, QuickKind } from "./QuickButtons";
import type { PlaybackSettings } from "./usePlaybackSettings";
import type { Transport } from "./useTransport";

type Props = {
  kind: QuickKind;
  /** 누른 버튼의 자리 */
  anchor: QuickAnchor;
  play: Transport;
  settings: PlaybackSettings;
  onClose: () => void;
};

const NAMES: Record<QuickKind, Words> = { loop: k("구간 반복"), rate: k("배속"), volume: k("볼륨") };
/** 재생 줄 배속 버튼 한 번에 바뀌는 양 */
const RATE_QUICK_STEP = 0.05;
const EDGE = 8;
const TAIL = 6;

/**
 * 재생 줄 버튼 위의 말풍선. 한 번에 하나만 열리고, 바깥을 누르면 닫힌다 (누름은 막지 않는다).
 * 버튼 안이 아니라 화면 맨 위 칸(헤더 아래를 채우는 칸)에 그린다: 안드로이드는 부모 칸 밖으로 나간 부분을 누를 수 없다.
 * 바깥 누름은 편집 화면이 누름이 시작될 때 알려 준다 (DancerMenu 와 같은 방식).
 */
export function QuickPopover({ kind, anchor, play, settings, onClose }: Props) {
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

  // 자리를 다 잰 뒤에 나타난다
  const pop = useAppear(140, root != null && popW > 0);

  const center = anchor.left - (root?.left ?? 0) + anchor.width / 2;
  // 볼륨은 버튼 가운데 위, 배속 · 반복은 버튼 왼쪽 끝에서 6px 왼쪽부터. 화면 밖으로는 나가지 않게
  const wanted = kind === "volume" ? center - popW / 2 : center - anchor.width / 2 - 6;
  const left = Math.max(EDGE, Math.min(wanted, (root?.w ?? 0) - popW - EDGE));
  const bottom = root ? root.h - (anchor.top - root.top) + (kind === "volume" ? 8 : 10) : 0;
  const tail = Math.max(14, Math.min(center - left - TAIL, popW - 14 - TAIL * 2));

  return (
    <View ref={layerRef} style={styles.layer} onLayout={onLayer} collapsable={false}>
      <Animated.View
        style={[styles.pop, kind === "volume" && styles.popVolume, { left, bottom, opacity: pop }]}
        onLayout={(e) => setPopW(e.nativeEvent.layout.width)}
        accessibilityLabel={t(NAMES[kind])}
      >
        {kind === "volume" ? <VolumeRow settings={settings} /> : kind === "loop" ? <LoopRow play={play} /> : <RateRow settings={settings} />}
        <View style={[styles.tail, { left: tail }]} />
      </Animated.View>
    </View>
  );
}

function VolumeRow({ settings: { volume, setVolume } }: { settings: PlaybackSettings }) {
  return (
    <>
      <Slider style={{ flex: 1 }} value={volume} onChange={setVolume} label={t("음악 볼륨")} />
      <Text style={styles.volumeValue}>{Math.round(volume * 100)}</Text>
    </>
  );
}

function LoopRow({ play: { loop, setLoopPoint, setLoopOn, clearLoop } }: { play: Transport }) {
  const { start, end, on } = loop;
  return (
    <>
      <PopButton small={t("시작")} text={start != null ? formatTime(start) : "—"} onPress={() => setLoopPoint("start")} />
      <PopButton small={t("끝")} text={end != null ? formatTime(end) : "—"} onPress={() => setLoopPoint("end")} />
      <PopButton
        text={on ? t("켜짐") : t("꺼짐")}
        style={on ? styles.loopOn : undefined}
        color={on ? colors.loop : colors.textSub}
        disabled={start == null || end == null}
        onPress={() => setLoopOn(!on)}
      />
      <PopIcon icon="trash-outline" label={t("구간 지우기")} disabled={start == null && end == null} onPress={clearLoop} />
    </>
  );
}

function RateRow({ settings: { rate, setRate } }: { settings: PlaybackSettings }) {
  return (
    <>
      <PopIcon icon="chevron-back" label={t("느리게")} disabled={rate <= RATE_MIN} onPress={() => setRate(clampRate(rate - RATE_QUICK_STEP))} />
      <PopButton text={formatRate(rate)} label={t("지금 {rate}, 눌러서 1배속", { rate: formatRate(rate) })} onPress={() => setRate(1)} />
      <PopIcon icon="chevron-forward" label={t("빠르게")} disabled={rate >= RATE_MAX} onPress={() => setRate(clampRate(rate + RATE_QUICK_STEP))} />
    </>
  );
}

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
      style={({ pressed }) => [styles.btn, pressed && styles.btnPressed, style, disabled && styles.off]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {small ? <Text style={styles.small}>{small}</Text> : null}
      <Text style={[styles.text, { color }]}>{text}</Text>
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
      style={[styles.icon, disabled && styles.off]}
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
  btn: {
    minWidth: 52,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
  },
  btnPressed: { backgroundColor: "rgba(236,236,238,0.08)" },
  loopOn: { borderColor: "transparent", backgroundColor: "rgba(56,189,248,0.18)" },
  text: { fontSize: 13, lineHeight: 16, fontWeight: "700", fontVariant: ["tabular-nums"] },
  small: { color: colors.textSub, fontSize: 10, lineHeight: 12, fontWeight: "500" },
  icon: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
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
