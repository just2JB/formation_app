import Ionicons from "@expo/vector-icons/Ionicons";
import { Children, type ComponentRef, type ReactNode, type Ref } from "react";
import { Animated, Pressable, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { useSquish } from "@/lib/hooks/useSquish";
import { colors, radius } from "@/lib/theme";

type GroupProps = {
  ref?: Ref<ComponentRef<typeof View>>;
  title?: string;
  /** 제목 줄 오른쪽 끝의 작은 글 */
  aside?: string;
  /** 묶음 아래 작은 글 */
  note?: string;
  children: ReactNode;
};

/** 설정 한 묶음: 제목과, 줄마다 가는 선으로 나눈 상자 */
export function SettingsGroup({ ref, title, aside, note, children }: GroupProps) {
  return (
    <View ref={ref} collapsable={ref ? false : undefined} style={styles.group}>
      {title ? (
        <View style={styles.head}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {aside ? <Text style={styles.aside}>{aside}</Text> : null}
        </View>
      ) : null}
      <View style={styles.box}>
        {Children.toArray(children).map((row, i) => (
          <View key={i} style={i > 0 && styles.line}>
            {row}
          </View>
        ))}
      </View>
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const TO_ICON = { screen: "chevron-forward", web: "open-outline", menu: "chevron-expand" } as const;

type RowProps = {
  label: string;
  /** 이름 아래 작은 글 */
  sub?: string;
  /** 오른쪽에 보일 지금 값 */
  value?: string;
  /** 아직 하지 않은 일이라 눌러서 할 것. 지금 값보다 밝게 */
  act?: string;
  /** 이름 앞에 둘 그림 */
  lead?: ReactNode;
  /** 누르면 나오는 것: 앱 안의 화면 · 브라우저 · 누른 자리의 메뉴 */
  to?: keyof typeof TO_ICON;
  danger?: boolean;
  disabled?: boolean;
  onPress?: (e: GestureResponderEvent) => void;
  /** 오른쪽 끝에 둘 것 */
  children?: ReactNode;
};

export function SettingsRow({ label, sub, value, act, lead, to, danger = false, disabled = false, onPress, children }: RowProps) {
  const body = (
    <>
      {lead}
      <View style={styles.body}>
        <Text style={[styles.label, danger && styles.danger]} numberOfLines={1}>
          {label}
        </Text>
        {sub ? (
          <Text style={styles.sub} numberOfLines={2}>
            {sub}
          </Text>
        ) : null}
      </View>
      {value || act ? (
        <Text style={[styles.value, act && styles.act]} numberOfLines={1}>
          {act ?? value}
        </Text>
      ) : null}
      {to ? <Ionicons name={TO_ICON[to]} size={16} color={colors.textMuted} /> : null}
      {children}
    </>
  );
  const { style: squish, press, release } = useSquish("row", disabled);
  if (!onPress) {
    return (
      <View style={styles.row} accessible={!children}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      style={({ pressed }) => [pressed && styles.pressed, disabled && styles.off]}
      onPressIn={press}
      onPressOut={release}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole={to === "web" ? "link" : "button"}
      accessibilityLabel={[label, act ?? value].filter(Boolean).join(", ")}
      accessibilityHint={sub}
    >
      {/* 상자의 모서리와 줄 사이의 선은 그대로 두고 안의 글자와 그림만 눌린다 */}
      <Animated.View style={[styles.row, squish]}>{body}</Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  head: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 24, paddingHorizontal: 4 },
  title: { flex: 1, color: colors.textSub, fontSize: 13, fontWeight: "600" },
  aside: { color: colors.textSub, fontSize: 13, fontVariant: ["tabular-nums"] },
  box: { borderRadius: radius.lg, backgroundColor: colors.surface, overflow: "hidden" },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSub },
  note: { paddingHorizontal: 4, color: colors.textSub, fontSize: 13, lineHeight: 19 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 52, paddingVertical: 12, paddingHorizontal: 16 },
  pressed: { backgroundColor: colors.surface2 },
  off: { opacity: 0.5 },
  body: { flex: 1, minWidth: 0, gap: 2 },
  label: { color: colors.text, fontSize: 15, lineHeight: 22 },
  danger: { color: colors.danger },
  sub: { color: colors.textSub, fontSize: 13, lineHeight: 18 },
  value: { flexShrink: 1, color: colors.textSub, fontSize: 14, fontVariant: ["tabular-nums"] },
  act: { color: colors.text, fontWeight: "600" },
});
