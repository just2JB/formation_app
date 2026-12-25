import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "@/lib/theme";

/** 대형을 열지 못했을 때: 까닭과 할 수 있는 일 하나 */
export function ProblemView({ text, button, onPress }: { text: string; button: string; onPress: () => void }) {
  return (
    <View style={styles.center}>
      <Text style={styles.problem}>{text}</Text>
      <Pressable style={({ pressed }) => [styles.button, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button">
        <Text style={styles.buttonText}>{button}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 20, padding: 24, backgroundColor: colors.bg },
  problem: { maxWidth: 320, color: colors.text, fontSize: 16, lineHeight: 24, textAlign: "center" },
  button: { height: 44, paddingHorizontal: 20, justifyContent: "center", borderRadius: radius.md, backgroundColor: colors.surface2 },
  buttonText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  pressed: { opacity: 0.6 },
});
