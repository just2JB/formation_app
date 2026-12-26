import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useEvent } from "@/lib/hooks/useEvent";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";

type Props = {
  label: string;
  value: number;
  min: number;
  max: number;
  /** 한 번 누를 때 바뀌는 만큼. 적은 값도 이 단위로 맞춘다 */
  step?: number;
  unit?: string;
  /** 좁은 자리: 이름을 가운데에, 버튼은 작게 */
  compact?: boolean;
  onChange: (next: number) => void;
};

/** − 값 + (웹 Stepper.jsx): 가운데 숫자는 눌러서 바로 적는다. 다 적으면(포커스가 빠지면) 반영 */
export function Stepper({ label, value, min, max, step = 0.5, unit = t("칸"), compact = false, onChange }: Props) {
  // 적는 중인 글자. 값이 바뀌면 그 값으로
  const [text, setText] = useState(String(value));
  const [saved, setSaved] = useState(value);
  if (saved !== value) {
    setSaved(value);
    setText(String(value));
  }
  /** 적은 숫자. 숫자가 아니면 원래 값 */
  const n = text.trim() ? Number(text.replace(",", ".")) : NaN;
  const typed = Number.isFinite(n) ? n : value;
  const set = (raw: number) => {
    const next = Math.min(max, Math.max(min, Math.round(Math.round(raw / step) * step * 100) / 100));
    setText(String(value));
    if (next !== value) onChange(next);
  };
  const commit = useEvent(() => {
    if (text !== String(value)) set(typed);
  });
  // 숫자 자판에는 닫는 키가 없어 적다가 바로 창을 닫기도 한다: 사라질 때도 반영한다
  useEffect(() => () => commit(), [commit]);

  const button = (icon: "remove" | "add", by: number, off: boolean) => (
    <Pressable
      style={({ pressed }) => [styles.btn, compact && styles.btnCompact, pressed && styles.btnPressed, off && styles.off]}
      disabled={off}
      onPress={() => set(typed + by)}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={by < 0 ? t("{label} 줄이기", { label }) : t("{label} 늘리기", { label })}
    >
      <Ionicons name={icon} size={16} color={colors.text} />
    </Pressable>
  );

  return (
    <View style={styles.wrap}>
      <Text style={[styles.label, compact && styles.labelCompact]}>{label}</Text>
      <View style={styles.box}>
        {button("remove", -step, typed <= min)}
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          onBlur={commit}
          selectTextOnFocus
          keyboardType="decimal-pad"
          maxLength={5}
          accessibilityLabel={`${label} (${unit})`}
        />
        {button("add", step, typed >= max)}
      </View>
    </View>
  );
}

const ink = (a: number) => `rgba(236,236,238,${a})`;

// 13-dancers-stage-settings.css .fmStepper
const styles = StyleSheet.create({
  wrap: { flex: 1, minWidth: 0, gap: 4 },
  label: { color: colors.textSub, fontSize: 12 },
  labelCompact: { textAlign: "center" },
  box: {
    flexDirection: "row",
    alignItems: "center",
    padding: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: ink(0.08),
    backgroundColor: colors.surface,
  },
  btn: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: ink(0.08) },
  btnCompact: { width: 28, height: 28 },
  btnPressed: { backgroundColor: ink(0.2) },
  off: { opacity: 0.3 },
  input: {
    flex: 1,
    minWidth: 0,
    height: 28,
    padding: 0,
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    textAlign: "center",
  },
});
