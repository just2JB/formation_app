import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentRef, Ref } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { colors, radius } from "@/lib/theme";

type Props = {
  ref?: Ref<ComponentRef<typeof View>>;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  /** 켜져 있으면 아이콘 동그라미를 채운다 */
  on?: boolean;
  /** 켜졌을 때 채우는 색 */
  tone?: string;
  busy?: boolean;
  /** 오른쪽 위 빨간 점 (메모 있음) */
  dot?: boolean;
  onPress: (e: GestureResponderEvent) => void;
  accessibilityLabel?: string;
};

/** 무대 아래 줄 버튼 (웹 fmActions: 동그란 아이콘 배지 + 옅게 채운 알약. 11-edit-polish + 20-memo-mobile) */
export function ActionPill({ ref, icon, label, on = false, tone = colors.text, busy = false, dot = false, onPress, accessibilityLabel }: Props) {
  return (
    <Pressable
      ref={ref}
      style={styles.pill}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: on }}
    >
      <View style={[styles.icon, on && { backgroundColor: tone }]}>
        {busy ? (
          <ActivityIndicator size={12} color={on ? colors.bg : colors.text} />
        ) : (
          <Ionicons name={icon} size={13} color={on ? colors.bg : colors.text} />
        )}
      </View>
      <Text style={styles.text}>{label}</Text>
      {dot ? <View style={styles.dot} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: "relative",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingLeft: 3,
    paddingRight: 11,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.07)",
  },
  icon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { color: colors.text, fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] },
  dot: { position: "absolute", top: 2, right: 3, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.danger },
});
