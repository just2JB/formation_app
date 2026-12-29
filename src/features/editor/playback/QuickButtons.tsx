import Ionicons from "@expo/vector-icons/Ionicons";
import { memo, useRef, useState, type ComponentRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSpot } from "@/features/helper/spots";
import { colors, radius } from "@/lib/theme";
import { formatRate } from "@/model/formationModel";
import { t } from "@/model/i18n";
import { ActionPill } from "../ui/ActionPill";

/*
 * 재생 줄의 빠른 버튼: 누르면 버튼 위에 말풍선(QuickPopover)이 뜬다 (웹 QuickControls.jsx · VolumeControl.jsx).
 * pill: 폰 세로 재생 모드의 무대 아래 줄에 놓는 모양 (인원 · 무대 설정과 같은 알약).
 */

export type QuickKind = "loop" | "rate" | "volume";
/** 누른 버튼의 자리 (pageX · pageY 기준) */
export type QuickAnchor = { left: number; top: number; width: number };
type OnOpen = (kind: QuickKind, anchor: QuickAnchor) => void;

/** 이 안에 두 번 누르면 음소거 (웹 dblclick) */
const DOUBLE_TAP_MS = 320;

function useAnchor(onOpen: (anchor: QuickAnchor) => void) {
  const anchorRef = useRef<ComponentRef<typeof View>>(null);
  const open = () => anchorRef.current?.measure((_x, _y, width, _h, left, top) => onOpen({ left, top, width }));
  return [anchorRef, open] as const;
}

/** 구간 반복 버튼 */
export const LoopQuickButton = memo(function LoopQuickButton({ on, onOpen, pill }: { on: boolean; onOpen: OnOpen; pill?: boolean }) {
  const [anchorRef, open] = useAnchor((anchor) => onOpen("loop", anchor));
  const a11y = on ? t("구간 반복 (켜짐)") : t("구간 반복 (꺼짐)");
  if (pill) {
    return <ActionPill ref={anchorRef} icon="repeat" label={t("구간 반복")} on={on} tone={colors.loop} onPress={open} accessibilityLabel={a11y} />;
  }
  return (
    <Pressable
      ref={anchorRef}
      style={[styles.quick, on && styles.loopOn]}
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
  const [anchorRef, open] = useAnchor((anchor) => onOpen("rate", anchor));
  const a11y = t("배속 {rate}", { rate: formatRate(rate) });
  if (pill) return <ActionPill ref={anchorRef} icon="speedometer-outline" label={a11y} on={rate !== 1} onPress={open} />;
  return (
    <Pressable
      ref={anchorRef}
      style={[styles.quick, rate !== 1 && styles.on]}
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={a11y}
    >
      <Text style={[styles.text, rate !== 1 && { color: colors.text }]}>{formatRate(rate)}</Text>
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
  const [anchorRef, open] = useAnchor(onOpen);
  const a11y = t("시작 카운트 설정 ({text})", { text });
  if (pill) {
    return (
      <ActionPill
        ref={anchorRef}
        icon="stopwatch-outline"
        label={on ? t("카운트 {text}", { text }) : t("시작 카운트")}
        on={on}
        onPress={open}
        accessibilityLabel={a11y}
      />
    );
  }
  return (
    <Pressable
      ref={anchorRef}
      style={[styles.quick, styles.countIn, on && styles.on]}
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={a11y}
    >
      <Ionicons name="stopwatch-outline" size={16} color={on ? colors.text : colors.textSub} />
      {on ? <Text style={[styles.text, { color: colors.text }]}>{text}</Text> : null}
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
  const [anchorRef, open] = useAnchor((anchor) => onOpen("volume", anchor));
  const spotRef = useSpot("volume");
  /** 음소거를 풀 때 돌아갈 크기 */
  const [heard, setHeard] = useState(volume || 1);
  if (volume > 0 && volume !== heard) setHeard(volume);
  const tappedAt = useRef(0);
  const press = () => {
    open();
    const now = Date.now();
    if (now - tappedAt.current < DOUBLE_TAP_MS) {
      tappedAt.current = 0;
      onVolume(volume > 0 ? 0 : heard);
    } else tappedAt.current = now;
  };
  return (
    <View ref={spotRef} collapsable={false}>
      <Pressable
        ref={anchorRef}
        style={[styles.volume, { width: size, height: size }]}
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={t("볼륨 {n}", { n: Math.round(volume * 100) })}
        accessibilityHint={t("두 번 누르면 음소거")}
      >
        <Ionicons
          name={volume <= 0 ? "volume-mute-outline" : volume < 0.5 ? "volume-low-outline" : "volume-high-outline"}
          size={iconSize}
          color={colors.text}
        />
      </Pressable>
    </View>
  );
});

// 21-landscape.css .fmPlayer__quick
const styles = StyleSheet.create({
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
  on: { borderColor: "transparent", backgroundColor: "rgba(236,236,238,0.14)" },
  loopOn: { borderColor: "transparent", backgroundColor: "rgba(56,189,248,0.18)" },
  text: { color: colors.textSub, fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"] },
  volume: { borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
});
