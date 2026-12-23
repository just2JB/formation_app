import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "@/lib/theme";

type Props = {
  icon?: keyof typeof Ionicons.glyphMap;
  text: string;
  button: string;
  disabled?: boolean;
  onPress: () => void;
  /** 있으면 닫기 버튼을 둔다 */
  onClose?: () => void;
};

/** 목록 위 한 줄 알림: 연결 문제, 연동 제안 */
export function ListNotice({ icon = "alert-circle-outline", text, button, disabled = false, onPress, onClose }: Props) {
  return (
    <View style={styles.box}>
      <Ionicons name={icon} size={18} color={colors.textSub} />
      <Text style={styles.text} accessibilityRole="alert">
        {text}
      </Text>
      <Pressable
        style={({ pressed }) => [styles.button, (pressed || disabled) && styles.dim]}
        onPress={onPress}
        disabled={disabled}
        hitSlop={8}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>{button}</Text>
      </Pressable>
      {onClose ? (
        <Pressable style={({ pressed }) => [styles.close, pressed && styles.dim]} onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="닫기">
          <Ionicons name="close" size={18} color={colors.textSub} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    marginBottom: 12,
    paddingVertical: 8,
    paddingLeft: 14,
    paddingRight: 8,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  text: { flex: 1, minWidth: 0, color: colors.text, fontSize: 13, lineHeight: 19 },
  button: { height: 32, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: "center", backgroundColor: colors.surface2 },
  buttonText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  close: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  dim: { opacity: 0.6 },
});
