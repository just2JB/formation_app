import { Ionicons } from "@expo/vector-icons";
import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, PAGE, radius } from "@/lib/theme";

export type HomeTab = "device" | "cloud";
export type HomeTabs = { tab: HomeTab; onTab: (next: HomeTab) => void };

const TABS: { key: HomeTab; label: string }[] = [
  { key: "device", label: "기기" },
  { key: "cloud", label: "클라우드" },
];

type Props = HomeTabs & {
  /** 오래 걸리는 일을 하는 동안 보일 말 */
  doing?: string | null;
  /** 오른쪽 버튼들 (HeaderIcon · HeaderButton) */
  children?: ReactNode;
};

/** 홈 맨 위 줄: 기기 · 클라우드를 제목처럼 크게 두고, 오른쪽에 할 일 */
export function HomeHeader({ tab, onTab, doing, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.wrap, { paddingTop: insets.top, paddingLeft: PAGE.pad + insets.left, paddingRight: PAGE.pad + insets.right }]}>
      <View style={styles.bar}>
        <View style={styles.tabs} accessibilityRole="tablist">
          {TABS.map(({ key, label }) => {
            const on = key === tab;
            return (
              <Pressable
                key={key}
                onPress={() => {
                  if (!on) onTab(key);
                }}
                hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                accessibilityRole="tab"
                accessibilityLabel={`${label} 대형`}
                accessibilityState={{ selected: on }}
                aria-selected={on}
              >
                <Text style={[styles.tab, on && styles.tabOn]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        {children}
      </View>
      {doing ? (
        <View style={styles.doing} accessibilityLiveRegion="polite">
          <ActivityIndicator size="small" color={colors.textSub} />
          <Text style={styles.doingText} numberOfLines={1}>
            {doing}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

type ButtonProps = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: (e: GestureResponderEvent) => void;
  disabled?: boolean;
};

export function HeaderIcon({ icon, label, onPress, disabled = false }: ButtonProps) {
  return (
    <Pressable
      style={({ pressed }) => [styles.icon, (pressed || disabled) && styles.dim]}
      onPress={onPress}
      disabled={disabled}
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={20} color={colors.text} />
    </Pressable>
  );
}

/** 이 화면에서 가장 자주 하는 일 */
export function HeaderButton({ icon, label, text, onPress, busy = false }: ButtonProps & { text: string; busy?: boolean }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && styles.dim]}
      onPress={onPress}
      disabled={busy}
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy }}
    >
      {busy ? (
        <ActivityIndicator size="small" color={colors.bg} />
      ) : (
        <>
          <Ionicons name={icon} size={17} color={colors.bg} />
          <Text style={styles.buttonText}>{text}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", maxWidth: PAGE.max, alignSelf: "center" },
  bar: { flexDirection: "row", alignItems: "center", height: 60, gap: 4 },
  tabs: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 16 },
  tab: { color: colors.textMuted, fontSize: 22, lineHeight: 30, fontWeight: "700" },
  tabOn: { color: colors.text },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    minWidth: 84,
    height: 36,
    marginLeft: 4,
    paddingLeft: 12,
    paddingRight: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
  },
  buttonText: { color: colors.bg, fontSize: 14, fontWeight: "700" },
  dim: { opacity: 0.6 },
  doing: { flexDirection: "row", alignItems: "center", gap: 8, height: 32, marginBottom: 4 },
  doingText: { flexShrink: 1, color: colors.textSub, fontSize: 13 },
});
