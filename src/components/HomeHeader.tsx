import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { colors, radius } from "@/lib/theme";

export type HomeTab = "device" | "cloud";
export type HomeTabs = { tab: HomeTab; onTab: (next: HomeTab) => void };

const TABS: { key: HomeTab; label: string }[] = [
  { key: "device", label: "기기" },
  { key: "cloud", label: "클라우드" },
];

type Props = HomeTabs & {
  /** 오른쪽 버튼 */
  action?: { icon: keyof typeof Ionicons.glyphMap; text: string; label: string; onPress: (e: GestureResponderEvent) => void };
  busy?: boolean;
  /** 오래 걸리는 일을 하는 동안 보일 말 */
  doing?: string | null;
  children?: ReactNode;
};

/** 홈 목록 맨 위: 기기 | 클라우드 와 새 대형 · 올리기 버튼 */
export function HomeHeader({ tab, onTab, action, busy = false, doing, children }: Props) {
  return (
    <>
      <View style={styles.bar}>
        <View style={styles.track} accessibilityRole="tablist">
          {TABS.map(({ key, label }) => {
            const on = key === tab;
            return (
              <Pressable
                key={key}
                style={[styles.seg, on && styles.segOn]}
                hitSlop={{ top: 6, bottom: 6 }}
                onPress={() => {
                  if (!on) onTab(key);
                }}
                accessibilityRole="tab"
                accessibilityLabel={`${label} 대형`}
                accessibilityState={{ selected: on }}
                aria-selected={on}
              >
                <Text style={[styles.segText, on && styles.segTextOn]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        {action ? (
          <Pressable
            style={styles.action}
            onPress={action.onPress}
            disabled={busy}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={action.label}
          >
            {busy ? (
              <ActivityIndicator size="small" color={colors.bg} />
            ) : (
              <>
                <Ionicons name={action.icon} size={16} color={colors.bg} />
                <Text style={styles.actionText}>{action.text}</Text>
              </>
            )}
          </Pressable>
        ) : null}
      </View>
      {doing ? (
        <Text style={styles.doing} accessibilityLiveRegion="polite">
          {doing}
        </Text>
      ) : null}
      {children}
    </>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 36, marginTop: 8, marginBottom: 14 },
  track: { flexDirection: "row", padding: 2, borderRadius: radius.pill, backgroundColor: "rgba(236,236,238,0.1)" },
  seg: { height: 32, paddingHorizontal: 16, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  segOn: { backgroundColor: colors.text },
  segText: { color: colors.textSub, fontSize: 14, fontWeight: "700" },
  segTextOn: { color: colors.bg },
  action: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minWidth: 76,
    height: 34,
    backgroundColor: colors.text,
    borderRadius: radius.pill,
    paddingHorizontal: 13,
  },
  actionText: { color: colors.bg, fontSize: 13, fontWeight: "700" },
  doing: { color: colors.textSub, fontSize: 13, marginBottom: 12 },
});
