import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "@/lib/theme";

type Props = {
  label: string;
  options: readonly string[];
  /** 고른 것 (몇 번째) */
  picked: number;
  onPick: (index: number) => void;
};

/** 둥근 알약 안에 나란히 놓고 하나를 고른다 (웹 .fmSeg) */
export function Segments({ label, options, picked, onPick }: Props) {
  return (
    <View style={styles.seg} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((text, i) => (
        <Pressable
          key={text}
          style={[styles.btn, picked === i && styles.btnOn]}
          accessibilityRole="radio"
          aria-checked={picked === i}
          onPress={() => onPick(i)}
        >
          <Text style={[styles.text, picked === i && styles.textOn]} numberOfLines={1}>
            {text}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

// 10-sheets.css .fmSeg
const styles = StyleSheet.create({
  seg: { flexDirection: "row", gap: 2, padding: 3, borderRadius: radius.pill, backgroundColor: "rgba(236,236,238,0.07)" },
  btn: { flex: 1, minWidth: 0, minHeight: 34, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", paddingVertical: 6 },
  btnOn: { backgroundColor: "rgba(236,236,238,0.16)" },
  text: { color: colors.textSub, fontSize: 13, fontVariant: ["tabular-nums"] },
  textOn: { color: colors.text, fontWeight: "700" },
});
