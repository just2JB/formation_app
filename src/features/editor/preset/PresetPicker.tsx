import { memo } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import type { XY } from "@/model/types";
import type { PresetDraft } from "./usePreset";

/** 배치 모양만 (점들을 감싼 범위에 맞춰 크게) */
const PresetThumb = memo(function PresetThumb({ spots, active }: { spots: XY[]; active: boolean }) {
  if (spots.length === 0) return <Svg width={56} height={50} />;
  const xs = spots.map((p) => p.x);
  const ys = spots.map((p) => p.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const span = Math.max(maxX - minX, maxY - minY, 1.5);
  const r = span * 0.068;
  const half = span / 2 + r * 2.2;
  return (
    <Svg width={56} height={50} viewBox={`${(minX + maxX) / 2 - half} ${(minY + maxY) / 2 - half} ${half * 2} ${half * 2}`}>
      {spots.map((p, i) => (
        <Circle key={i} cx={p.x} cy={p.y} r={r} fill={active ? colors.bg : colors.text} />
      ))}
    </Svg>
  );
});

/** 프리셋 종류와 그 배치들. pairs: 한 줄에 두 장 (좁은 폰 가로) */
export function PresetPicker({ preset, pairs }: { preset: PresetDraft; pairs: boolean }) {
  const { catalog, category, item } = preset;
  if (!category) return <Text style={styles.none}>{t("참여하는 사람 없음")}</Text>;
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.kinds}>
        {catalog.map((kind) => {
          const on = kind.id === category.id;
          return (
            <Pressable
              key={kind.id}
              style={[styles.kind, on && styles.on]}
              onPress={() => preset.pickCategory(kind)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.kindText, on && styles.onText]}>{kind.label}</Text>
              <Text style={[styles.kindCount, on && styles.onText]}>{kind.items.length}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={styles.cards}>
        {category.items.map((option) => {
          const on = option === item;
          return (
            <Pressable
              key={option.key}
              style={[styles.card, pairs && styles.cardPair, on && styles.on]}
              onPress={() => preset.pickItem(option.key)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              <PresetThumb spots={option.spots} active={on} />
              <Text style={[styles.name, on && styles.onText]} numberOfLines={2}>
                {option.presetLabel}
              </Text>
              {option.label ? (
                <Text style={[styles.detail, on && styles.detailOn]} numberOfLines={2}>
                  {option.label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

// 16-preset.css
const styles = StyleSheet.create({
  none: { color: colors.textSub, fontSize: 12 },
  on: { backgroundColor: colors.text },
  onText: { color: colors.bg },
  kinds: { gap: 6, paddingBottom: 2 },
  kind: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.07)",
  },
  kindText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  kindCount: { color: colors.textSub, fontSize: 11, fontWeight: "500" },
  cards: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  card: {
    width: "31%",
    minWidth: 86,
    flexGrow: 1,
    maxWidth: "33%",
    borderRadius: 16,
    backgroundColor: "rgba(236,236,238,0.05)",
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: "center",
    gap: 2,
  },
  cardPair: { width: "46%", maxWidth: "50%" },
  name: { color: colors.text, fontSize: 12, fontWeight: "700", textAlign: "center", marginTop: 2 },
  detail: { color: colors.textSub, fontSize: 11, textAlign: "center" },
  detailOn: { color: "rgba(11,11,12,0.65)" },
});
