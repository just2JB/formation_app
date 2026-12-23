import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "@/lib/theme";

/** 목록 화면(휴지통 · 차단한 사람)의 카드 안 글자 버튼 */
export function TextButton({ text, label, danger = false, disabled, onPress }: { text: string; label: string; danger?: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.button, (pressed || disabled) && styles.pressed]}
      onPress={onPress}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text style={[styles.buttonText, danger && { color: colors.danger }]}>{text}</Text>
    </Pressable>
  );
}

/** 목록 화면의 알림 줄: 까닭과 할 수 있는 일 하나 */
export function Notice({ text, button, onPress }: { text: string; button: string; onPress: () => void }) {
  return (
    <View style={styles.notice}>
      <Text style={styles.noticeText} accessibilityRole="alert">
        {text}
      </Text>
      <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button">
        <Text style={styles.noticeButton}>{button}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.5 },
  button: { height: 32, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: "center", backgroundColor: "rgba(236,236,238,0.08)" },
  buttonText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  noticeText: { flex: 1, color: colors.text, fontSize: 13, lineHeight: 19 },
  noticeButton: { color: colors.text, fontSize: 13, fontWeight: "700", textDecorationLine: "underline" },
});
