import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text } from "react-native";
import { colors, radius } from "@/lib/theme";

type ButtonProps = { icon: keyof typeof Ionicons.glyphMap; disabled?: boolean; onPress: () => void };

export function IconButton({ icon, label, disabled = false, onPress }: ButtonProps & { label: string }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.icon, pressed && styles.pressed, disabled && styles.off]}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={18} color={colors.text} />
    </Pressable>
  );
}

export function ActionButton({ icon, text, primary = false, disabled = false, onPress }: ButtonProps & { text: string; primary?: boolean }) {
  const color = primary ? colors.bg : colors.text;
  return (
    <Pressable
      style={({ pressed }) => [styles.action, primary && styles.actionPrimary, pressed && !primary && styles.pressed]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Ionicons name={icon} size={15} color={color} />
      <Text style={[styles.actionText, { color }]} numberOfLines={1}>
        {text}
      </Text>
    </Pressable>
  );
}

const ink = (a: number) => `rgba(236,236,238,${a})`;

// 10-sheets.css (.fmBtn--small)
const styles = StyleSheet.create({
  off: { opacity: 0.4 },
  pressed: { backgroundColor: ink(0.16) },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  action: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: ink(0.08),
  },
  actionPrimary: { backgroundColor: colors.text },
  actionText: { fontSize: 13, fontWeight: "600" },
});
