import { Pressable, StyleSheet, Text } from "react-native";
import { colors } from "@/lib/theme";

type Props = { label: string; disabled?: boolean; onPress: () => void };

/** 밑줄 글자 버튼 (웹 .fmPanel__linkBtn) */
export function LinkButton({ label, disabled = false, onPress }: Props) {
  return (
    <Pressable onPress={onPress} disabled={disabled} hitSlop={10} accessibilityRole="button" style={disabled && styles.off}>
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  text: { color: colors.text, fontSize: 13, textDecorationLine: "underline" },
  off: { opacity: 0.4 },
});
