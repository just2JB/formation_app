import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/lib/theme";
import { tapTempo } from "@/model/formationModel";
import { t } from "@/model/i18n";

type Props = {
  playing: boolean;
  onToggle: () => void;
  onApply: (bpm: number) => void;
};

/** 수동으로 찾기: 음악에 맞춰 박마다 누른 시각(실제 시계). 2초 넘게 쉬면 새로 센다 */
export function TapTempo({ playing, onToggle, onApply }: Props) {
  const [taps, setTaps] = useState<number[]>([]);
  const found = tapTempo(taps, null) as { bpm: number } | null;
  const tap = () => {
    const now = Date.now();
    setTaps((prev) => (prev.length && now - prev[prev.length - 1] > 2000 ? [now] : [...prev.slice(-15), now]));
  };

  return (
    <View style={styles.box}>
      <Text style={styles.hint}>
        {t("박자에 맞춰 네 번 이상 누르기")}
      </Text>
      <View style={styles.row}>
        <Pressable style={styles.play} onPress={onToggle} accessibilityRole="button" accessibilityLabel={playing ? t("멈추기") : t("재생")}>
          <Ionicons name={playing ? "pause" : "play"} size={18} color={colors.text} />
        </Pressable>
        <Pressable
          style={({ pressed }) => [styles.pad, pressed && styles.padOn]}
          onPressIn={tap}
          accessibilityRole="button"
          {...WEB_NO_DELAY}
        >
          <Text style={styles.num}>{found ? found.bpm : taps.length || t("탭")}</Text>
          <Text style={styles.small}>{found ? "BPM" : taps.length ? t("번") : t("박마다")}</Text>
        </Pressable>
      </View>
      <View style={styles.row}>
        <Pressable style={[styles.btn, !taps.length && styles.off]} disabled={!taps.length} onPress={() => setTaps([])}>
          <Text style={styles.btnText}>{t("다시")}</Text>
        </Pressable>
        <Pressable style={[styles.btn, found ? styles.apply : styles.off]} disabled={!found} onPress={() => found && onApply(found.bpm)}>
          <Text style={[styles.btnText, found && { color: colors.bg }]}>{found ? t("{bpm} BPM 적용", { bpm: found.bpm }) : t("적용")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** 웹 Pressable 은 50ms 보다 짧게 누르면 onPressIn 을 버린다 (가볍게 두드린 박이 빠짐) */
const WEB_NO_DELAY = Platform.OS === "web" ? { delayPressIn: 0 } : null;

// .fmTapFind
const styles = StyleSheet.create({
  off: { opacity: 0.4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  hint: { color: colors.textSub, fontSize: 12 },
  box: { gap: 8, padding: 10, borderRadius: 12, backgroundColor: "rgba(236,236,238,0.05)" },
  play: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  pad: {
    flex: 1,
    height: 72,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.16)",
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  padOn: { backgroundColor: "rgba(236,236,238,0.12)" },
  num: { color: colors.text, fontSize: 24, lineHeight: 30, fontWeight: "800", fontVariant: ["tabular-nums"] },
  small: { color: colors.textSub, fontSize: 11, fontWeight: "600" },
  btn: {
    flex: 1,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "rgba(236,236,238,0.08)",
  },
  apply: { backgroundColor: colors.text },
  btnText: { color: colors.text, fontSize: 13, fontWeight: "600" },
});
