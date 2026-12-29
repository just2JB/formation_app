import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentProps, ComponentRef, Ref } from "react";
import { Pressable, StyleSheet, Text, type View } from "react-native";
import { useSpot } from "@/features/helper/spots";
import { colors, radius } from "@/lib/theme";
import type { SpotName } from "@/model/helperTopics";

/**
 * 고른 사람 막대의 네 모양.
 * dock: 폰 세로의 아래 칸 · strip: 폰 가로의 한 줄 띠 · float: 무대 위에 뜬 알약(PC · 패드) · mini: 좁은 화면의 뜬 막대(아이콘만)
 */
export type BarVariant = "dock" | "strip" | "float" | "mini";

export type BarAction = {
  /** 젤리가 가리킬 때의 이름 */
  spot?: SpotName;
  icon: ComponentProps<typeof Ionicons>["name"];
  label: string;
  on?: boolean;
  disabled?: boolean;
  onPress: () => void;
};

type Props = BarAction & {
  /** 주면 spot 은 등록하지 않는다 */
  ref?: Ref<ComponentRef<typeof View>>;
  variant: BarVariant;
  /** mini 에서 칸을 나눠 채우지 않고 정한 너비로 (px) */
  fixedW?: number;
};

const ICON = { dock: 20, strip: 16, float: 18, mini: 17 };

export function BarButton({ ref, spot, variant, icon, label, on = false, disabled = false, onPress, fixedW }: Props) {
  const spotRef = useSpot(ref ? null : (spot ?? null));
  const box = [styles[variant], variant === "mini" && (fixedW ? { width: fixedW } : styles.grow)];
  return (
    <Pressable
      ref={ref ?? spotRef}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: on, disabled }}
      style={({ pressed }) => [box, on && styles.on, disabled && styles.off, pressed && !disabled && styles.pressed]}
    >
      <Ionicons name={icon} size={ICON[variant]} color={on ? colors.bg : colors.text} />
      {variant === "mini" ? null : (
        <Text style={[styles.text, variant === "dock" && styles.dockText, variant === "strip" && styles.stripText, on && styles.onText]} numberOfLines={1}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

// 12-selection.css · 14-focus.css · 23-mobile-selection.css .fmSelBar__btn
const styles = StyleSheet.create({
  dock: {
    flex: 1,
    minWidth: 0,
    paddingTop: 10,
    paddingHorizontal: 4,
    paddingBottom: 8,
    borderRadius: 14,
    backgroundColor: "rgba(236,236,238,0.06)",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  strip: {
    minWidth: 52,
    paddingTop: 5,
    paddingHorizontal: 8,
    paddingBottom: 4,
    borderRadius: 12,
    backgroundColor: "rgba(236,236,238,0.06)",
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
  },
  float: {
    alignItems: "center",
    justifyContent: "center",
    minWidth: 54,
    paddingTop: 6,
    paddingHorizontal: 8,
    paddingBottom: 5,
    borderRadius: radius.pill,
    gap: 2,
  },
  mini: { height: 34, minWidth: 34, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
  text: { color: colors.text, fontSize: 11, fontWeight: "600" },
  dockText: { maxWidth: "100%" },
  stripText: { fontSize: 10 },
  on: { backgroundColor: colors.text },
  onText: { color: colors.bg },
  off: { opacity: 0.35 },
  pressed: { transform: [{ scale: 0.94 }] },
});
