import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/lib/theme";
import { COUNTDOWN_OPTIONS, COUNT_5678, countInLabel } from "@/model/formationModel";
import { PillSwitch } from "./OptionSheet";

type Props = {
  countdownSec: number;
  onCountdownSec: (next: number) => void;
  countInBeats: boolean;
  onCountInBeats: (on: boolean) => void;
  /** 박자 카운트를 켜고 템포도 있어 박자로 셀 수 있다 */
  canBeatCount: boolean;
};

/** 재생 전 카운트 고르기 (웹 PlaybackSettings.jsx only="count") */
export function CountInSettings({ countdownSec, onCountdownSec, countInBeats, onCountInBeats, canBeatCount }: Props) {
  const unit = canBeatCount && countInBeats ? "박" : "초";
  // 5·6·7·8 은 박자로 셀 때만 (초로 세면 4초로)
  const options: number[] = unit === "박" ? COUNTDOWN_OPTIONS : COUNTDOWN_OPTIONS.filter((v: number) => v !== COUNT_5678);
  const shown = unit === "초" && countdownSec === COUNT_5678 ? 4 : countdownSec;
  return (
    <View style={styles.detail}>
      <View style={styles.head}>
        <Text style={styles.title}>재생 전 카운트</Text>
        {canBeatCount ? <PillSwitch label="박자로 세기" value={countInBeats} onChange={onCountInBeats} /> : null}
      </View>
      <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="재생 전 카운트">
        {options.map((value) => {
          const on = shown === value;
          return (
            <Pressable
              key={value}
              style={[styles.chip, on && styles.chipOn]}
              onPress={() => onCountdownSec(value)}
              accessibilityRole="radio"
              aria-checked={on}
            >
              <Text style={[styles.chipText, on && { color: colors.bg }]} numberOfLines={1}>
                {countInLabel(value, unit)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// 10-sheets.css .fmOptDetail · .fmChips · .fmChip--grow
const styles = StyleSheet.create({
  detail: { gap: 10, padding: 12, borderRadius: 14, backgroundColor: "rgba(236,236,238,0.05)" },
  head: { minHeight: 24, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { color: colors.text, fontSize: 13, fontWeight: "700" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    flexGrow: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    alignItems: "center",
    backgroundColor: "rgba(236,236,238,0.08)",
  },
  chipOn: { backgroundColor: colors.text },
  chipText: { color: colors.text, fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },
});
