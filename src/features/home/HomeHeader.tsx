import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { headerTitle, PageHeader } from "@/components/PageHeader";
import { colors } from "@/lib/theme";

export type HomeTab = "device" | "cloud";
export type HomeTabs = { tab: HomeTab; onTab: (next: HomeTab) => void };

const TABS: { key: HomeTab; label: string }[] = [
  { key: "device", label: "기기" },
  { key: "cloud", label: "클라우드" },
];

type Props = HomeTabs & { doing?: string | null; children?: ReactNode };

/** 대형 탭의 맨 위 줄: 기기 · 클라우드를 제목처럼 크게 두고, 오른쪽에 할 일 */
export function HomeHeader({ tab, onTab, doing, children }: Props) {
  return (
    <PageHeader
      doing={doing}
      title={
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
                <Text style={[headerTitle, !on && styles.off]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
      }
    >
      {children}
    </PageHeader>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: "row", alignItems: "center", gap: 16 },
  off: { color: colors.textMuted },
});
