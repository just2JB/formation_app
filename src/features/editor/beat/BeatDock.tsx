import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSpot } from "@/features/helper/spots";
import type { BeatDisplay } from "@/lib/storage/useSavedSetting";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";

const BEATS = [1, 2, 3, 4, 5, 6, 7, 8];

type Props = {
  /** 지금 몇 번째 8카운트 (첫 8카운트 앞이면 null) · 몇 박 (안 세는 중이면 null) */
  eight: number | null;
  beat: number | null;
  /** dots(점 + 숫자) · big(큰 숫자) · small(숫자만 작게) · off(숨김) */
  display: BeatDisplay;
  enabled: boolean;
  bpm: number | null;
  /** 메트로놈 · 음악 끄기 중 하나라도 켜져 있음 */
  marked: boolean;
  onOpen: () => void;
};

/** 웹 BeatDock.jsx: 무대 오른쪽 위 박자 카운트 버튼 + 켜져 있으면 지금 카운트. 박이 바뀔 때만 다시 그린다 */
export const BeatDock = memo(function BeatDock({ eight, beat, display, enabled, bpm, marked, onOpen }: Props) {
  const spotRef = useSpot("beat");
  return (
    <View style={styles.dock} pointerEvents="box-none">
      {beat != null && display !== "off" ? (
        <View style={styles.beat} pointerEvents="none" accessible accessibilityLabel={eight != null ? t("{n}번째 8카운트 {beat}박", { n: eight, beat }) : t("{n}박", { n: beat })}>
          {display !== "small" && eight != null ? <Text style={[styles.eight, display === "big" && styles.eightBig]}>{eight}</Text> : null}
          {display === "dots" ? (
            <View style={styles.dots}>
              {BEATS.map((n) => (
                <View
                  key={n}
                  style={[styles.dot, n < beat && styles.dotPast, n === beat && styles.dotOn, n === beat && n === 1 && styles.dotOne]}
                />
              ))}
            </View>
          ) : null}
          <Text style={[styles.num, display === "big" && styles.numBig, display === "small" && styles.numSmall]}>{beat}</Text>
        </View>
      ) : null}
      <Pressable
        ref={spotRef}
        style={[styles.btn, enabled && styles.btnOn]}
        onPress={onOpen}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={enabled ? t("박자 카운트 켜짐 · 설정") : t("박자 카운트 꺼짐 · 설정")}
      >
        <Ionicons name="pulse-outline" size={17} color={enabled ? "#000" : "rgba(255,255,255,0.75)"} />
        {marked && bpm ? <View style={styles.mark} /> : null}
      </Pressable>
    </View>
  );
});

// 08-beat.css · 19-waveform-export.css
const styles = StyleSheet.create({
  dock: { position: "absolute", top: 10, right: 10, zIndex: 3, flexDirection: "row", alignItems: "center", gap: 6 },
  beat: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  eight: { color: "rgba(255,255,255,0.7)", fontSize: 12, fontWeight: "600", fontVariant: ["tabular-nums"] },
  eightBig: { fontSize: 13 },
  dots: { flexDirection: "row", gap: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "rgba(255,255,255,0.22)" },
  dotPast: { backgroundColor: "rgba(255,255,255,0.5)" },
  dotOn: { backgroundColor: "#fff", transform: [{ scale: 1.35 }] },
  dotOne: { backgroundColor: colors.ok },
  num: { minWidth: 10, color: "#fff", fontSize: 17, fontWeight: "800", textAlign: "center", fontVariant: ["tabular-nums"] },
  numBig: { minWidth: 20, fontSize: 32, lineHeight: 36 },
  numSmall: { minWidth: 8, fontSize: 14 },
  btn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  btnOn: { borderColor: "#fff", backgroundColor: "#fff" },
  mark: {
    position: "absolute",
    top: -3,
    right: -3,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: "#000",
    backgroundColor: colors.ok,
  },
});
