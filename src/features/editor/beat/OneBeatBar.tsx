import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import type { TempoActions } from "./useTempoEditor";

type Props = {
  actions: TempoActions;
  /** 고른 구간과 그 구간의 1박 자리 */
  sec: number;
  offsetMs: number;
  hasBpm: boolean;
  playing: boolean;
  onToggle: () => void;
};

/** 재생 · 1박 미세 조정 · 여기를 1박으로 */
export function OneBeatBar({ actions, sec, offsetMs, hasBpm, playing, onToggle }: Props) {
  const canPlay = playing || hasBpm;
  return (
    <View style={styles.row}>
      <Pressable
        style={[styles.play, !playing && styles.playGo, !canPlay && styles.off]}
        disabled={!canPlay}
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={playing ? t("멈추기") : t("들어보기")}
      >
        <Ionicons name={playing ? "pause" : "play"} size={18} color={playing ? colors.text : colors.bg} />
      </Pressable>
      {hasBpm ? (
        <>
          <View style={styles.nudge}>
            <Pressable style={styles.nudgeBtn} onPress={() => actions.nudgeBeat(-10, sec)} accessibilityRole="button" accessibilityLabel={t("10ms 앞으로")}>
              <Ionicons name="remove" size={16} color={colors.text} />
            </Pressable>
            <Text style={styles.nudgeText}>{(offsetMs / 1000).toFixed(2)}s</Text>
            <Pressable style={styles.nudgeBtn} onPress={() => actions.nudgeBeat(10, sec)} accessibilityRole="button" accessibilityLabel={t("10ms 뒤로")}>
              <Ionicons name="add" size={16} color={colors.text} />
            </Pressable>
          </View>
          <Pressable style={styles.mark} onPress={() => actions.markBeatOne(sec)} accessibilityRole="button">
            <Text style={styles.markText} numberOfLines={1}>
              {t("여기를 1박으로")}
            </Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

// .fmFirst__bar
const styles = StyleSheet.create({
  off: { opacity: 0.4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  play: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(236,236,238,0.1)" },
  playGo: { backgroundColor: colors.text },
  nudge: { flexDirection: "row", alignItems: "center", height: 40, borderRadius: radius.pill, backgroundColor: "rgba(236,236,238,0.07)" },
  nudgeBtn: { width: 36, height: 40, alignItems: "center", justifyContent: "center" },
  nudgeText: { minWidth: 54, textAlign: "center", color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  mark: {
    flex: 1,
    height: 40,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: "rgba(236,236,238,0.08)",
  },
  markText: { color: colors.text, fontSize: 13, fontWeight: "600" },
});
