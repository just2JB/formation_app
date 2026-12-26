import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import type { Dancer } from "@/model/types";
import type { PresetDraft } from "./usePreset";

/** color 가 없으면 사람이 아닌 고르기 ('정하지 않음') */
function Chip({ name, color, on, onPress }: { name: string; color?: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      style={[styles.chip, on && styles.chipOn, on && { borderColor: color ?? colors.text }]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      {color ? <View style={[styles.dot, { backgroundColor: color }, !on && styles.dotOff]} /> : null}
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{name}</Text>
    </Pressable>
  );
}

type Props = { preset: PresetDraft; dancers: Dancer[]; onBack: () => void };

/** 프리셋 창 한 단계 안쪽: 참여 인원과 센터 */
export function PresetDancers({ preset, dancers, onBack }: Props) {
  const { joined, allJoined, center } = preset;
  return (
    <View style={styles.page}>
      <Pressable style={styles.back} onPress={onBack} accessibilityRole="button">
        <Ionicons name="chevron-back" size={18} color={colors.text} />
        <Text style={styles.backText}>{t("댄서 설정")}</Text>
      </Pressable>

      <View style={styles.box}>
        <View style={styles.head}>
          <Text style={styles.title}>
            {t("참여 인원")}{" "}
            <Text style={styles.count}>
              {joined.length}/{dancers.length}
            </Text>
          </Text>
          <Pressable style={styles.all} onPress={preset.toggleAll} accessibilityRole="button">
            <Text style={styles.allText}>{allJoined ? t("모두 빼기") : t("모두 넣기")}</Text>
          </Pressable>
        </View>
        <View style={styles.chips}>
          {dancers.map((d) => (
            <Chip key={d.id} name={d.name} color={d.color} on={preset.isJoined(d.id)} onPress={() => preset.toggleJoined(d.id)} />
          ))}
        </View>
        {!allJoined && joined.length > 0 ? <Text style={styles.hint}>{t("빠진 사람은 무대 양쪽 끝에 배치")}</Text> : null}
      </View>

      {joined.length > 1 ? (
        <View style={styles.box}>
          <Text style={styles.title}>{t("센터")}</Text>
          <View style={styles.chips}>
            <Chip name={t("정하지 않음")} on={!center} onPress={() => preset.pickCenter(null)} />
            {joined.map((d) => {
              const on = d.id === center?.id;
              return <Chip key={d.id} name={d.name} color={d.color} on={on} onPress={() => preset.pickCenter(on ? null : d.id)} />;
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

// 16-preset.css
const styles = StyleSheet.create({
  page: { gap: 10 },
  back: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingVertical: 4 },
  backText: { color: colors.text, fontSize: 15, fontWeight: "700" },
  box: { backgroundColor: colors.surface, borderRadius: 18, padding: 14, gap: 10 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  title: { color: colors.text, fontSize: 14, fontWeight: "700" },
  count: { color: colors.textSub, fontWeight: "500" },
  all: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: "rgba(236,236,238,0.07)" },
  allText: { color: colors.text, fontSize: 12, fontWeight: "600" },
  hint: { color: colors.textSub, fontSize: 12 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: "transparent",
    backgroundColor: "rgba(236,236,238,0.06)",
  },
  chipOn: { backgroundColor: "rgba(255,255,255,0.12)" },
  chipText: { color: colors.textSub, fontSize: 13 },
  chipTextOn: { color: colors.text, fontWeight: "600" },
  dot: { width: 9, height: 9, borderRadius: 4.5 },
  dotOff: { opacity: 0.45 },
});
