import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { colors } from "@/lib/theme";
import { DANCER_COLORS } from "@/model/formationModel";
import { t } from "@/model/i18n";

type Props = {
  /** 지금 색. 여러 명의 색이 서로 다르면 null */
  value: string | null;
  onPick: (color: string) => void;
  style?: StyleProp<ViewStyle>;
};

/** 인원 색 고르기 (웹 .fmSwatch) */
export function ColorSwatches({ value, onPick, style }: Props) {
  return (
    <View style={[styles.row, style]} accessibilityLabel={t("색 고르기")}>
      {DANCER_COLORS.map((color: string) => (
        <Pressable
          key={color}
          onPress={() => onPick(color)}
          accessibilityRole="button"
          accessibilityLabel={t("색 {color}", { color })}
          aria-pressed={value === color}
          style={({ pressed }) => [
            styles.swatch,
            { backgroundColor: color },
            value === color && styles.on,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.inset} />
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  swatch: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: "transparent" },
  inset: { flex: 1, borderRadius: 10, borderWidth: 1, borderColor: "rgba(0,0,0,0.25)" },
  on: { borderColor: colors.text },
  pressed: { transform: [{ scale: 0.88 }] },
});
