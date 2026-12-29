import type { ComponentRef, Ref } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/lib/theme";

type Tab<K extends string> = { key: K; label: string; /** 이름 옆 작은 숫자 */ meta?: number | null; ref?: Ref<ComponentRef<typeof View>> };

/** 창 안에서 화면을 바꾸는 밑줄 탭 (웹 .fmBeatModal__tabs) */
export function SheetTabs<K extends string>({ tabs, value, onChange, inset = 0 }: { tabs: Tab<K>[]; value: K; onChange: (next: K) => void; inset?: number }) {
  return (
    <View style={[styles.tabs, { marginHorizontal: inset }]} accessibilityRole="tablist">
      {tabs.map(({ key, label, meta, ref }) => {
        const on = key === value;
        return (
          <Pressable key={key} ref={ref} style={styles.tab} onPress={() => onChange(key)} accessibilityRole="tab" aria-selected={on}>
            <Text style={[styles.text, on && { color: colors.text }]}>{label}</Text>
            {meta ? <Text style={styles.meta}>{meta}</Text> : null}
            {on ? <View style={styles.line} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: "row", gap: 4, borderBottomWidth: 1, borderColor: colors.surface2 },
  tab: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 11, paddingHorizontal: 12 },
  text: { color: colors.textSub, fontSize: 14, fontWeight: "600" },
  meta: { color: colors.textSub, fontSize: 11, fontVariant: ["tabular-nums"] },
  line: { position: "absolute", left: 8, right: 8, bottom: -1, height: 2, borderRadius: 2, backgroundColor: colors.text },
});
