import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { PopMenu } from "@/components/PopMenu";
import { colors, radius } from "@/lib/theme";
import { centerStats, formationLabel } from "@/model/formationModel";
import type { ChoreoDoc } from "@/model/types";

type Props = {
  doc: ChoreoDoc;
  /** null 이면 자동 */
  onSetCenter: (formationIndex: number, dancerId: string | null) => void;
};

type Stats = {
  totalMs: number;
  byId: Record<string, number>;
  perFormation: { id: string | null; autoId: string | null; manual: boolean; ms: number }[];
};

const seconds = (ms: number) => `${Math.round(ms / 1000)}초`;

/** 눌러서 펼치는 센터 시간 (웹 CenterStats.jsx). 펼쳤을 때만 센다 */
export function CenterStats(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.wrap}>
      <Pressable
        style={styles.toggle}
        onPress={() => setOpen((now) => !now)}
        hitSlop={8}
        accessibilityRole="button"
        aria-expanded={open}
      >
        <Text style={styles.toggleText}>센터 시간 보기</Text>
        <Ionicons name={open ? "chevron-up" : "chevron-down"} size={14} color={colors.textSub} />
      </Pressable>
      {open ? <CenterTimes {...props} /> : null}
    </View>
  );
}

/** 사람별 센터 시간과, 대형마다 누가 센터인지 */
function CenterTimes({ doc, onSetCenter }: Props) {
  /** 센터를 고르는 중인 대형과 누른 자리 */
  const [picking, setPicking] = useState<{ index: number; x: number; y: number } | null>(null);
  const { totalMs, byId, perFormation } = centerStats(doc) as Stats;
  const msOf = (id: string) => byId[id] ?? 0;
  const nameOf = (id: string | null) => doc.dancers.find((d) => d.id === id)?.name ?? "없음";
  const ranked = doc.dancers.filter((d) => msOf(d.id) > 0).sort((a, b) => msOf(b.id) - msOf(a.id));
  const target = picking ? doc.formations[picking.index] : null;
  const now = picking ? perFormation[picking.index] : null;

  return (
    <>
      <Text style={styles.hint}>대형마다 맨 앞 가운데 사람 기준</Text>
      {ranked.length === 0 ? (
        <Text style={styles.hint}>센터 없음</Text>
      ) : (
        <View style={styles.list}>
          {ranked.map(({ id, name, color }) => {
            const percent = Math.round((msOf(id) / Math.max(1, totalMs)) * 100);
            return (
              <View key={id} style={styles.row}>
                <View style={[styles.dot, { backgroundColor: color }]} />
                <Text style={styles.name} numberOfLines={1}>
                  {name}
                </Text>
                <View style={styles.bar}>
                  <View style={[styles.fill, { width: `${percent}%`, backgroundColor: color }]} />
                </View>
                <Text style={styles.value}>
                  {seconds(msOf(id))} <Text style={styles.percent}>{percent}%</Text>
                </Text>
              </View>
            );
          })}
        </View>
      )}

      <Text style={styles.sub}>대형별 센터</Text>
      <View style={styles.forms}>
        {doc.formations.map((formation, index) => {
          const { id, autoId, manual, ms } = perFormation[index];
          const label = formationLabel(formation, index);
          const who = manual ? nameOf(id) : `자동 · ${nameOf(autoId)}`;
          return (
            <View key={formation.id} style={styles.form}>
              <Text style={styles.formIndex}>{index + 1}</Text>
              <Text style={styles.formName} numberOfLines={1}>
                {label}
              </Text>
              <Text style={styles.formMs}>{seconds(ms)}</Text>
              <Pressable
                style={[styles.select, manual && styles.selectOn]}
                onPress={(e) => setPicking({ index, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel={`${label} 센터 ${who}`}
              >
                <Text style={[styles.selectText, manual && styles.selectTextOn]} numberOfLines={1}>
                  {who}
                </Text>
                <Ionicons name="chevron-down" size={12} color={manual ? colors.text : colors.textSub} />
              </Pressable>
            </View>
          );
        })}
      </View>

      {picking && target && now ? (
        <PopMenu
          x={picking.x}
          y={picking.y}
          label="센터 고르기"
          title={`${formationLabel(target, picking.index)} 센터`}
          onClose={() => setPicking(null)}
          items={[
            {
              key: "auto",
              label: `자동 · ${nameOf(now.autoId)}`,
              checked: !now.manual,
              onPress: () => onSetCenter(picking.index, null),
            },
            ...doc.dancers.map((d) => ({
              key: d.id,
              label: d.name,
              checked: now.manual && now.id === d.id,
              onPress: () => onSetCenter(picking.index, d.id),
            })),
          ]}
        />
      ) : null}
    </>
  );
}

const ink = (a: number) => `rgba(236,236,238,${a})`;

// 16-preset.css .fmCenterStat
const styles = StyleSheet.create({
  wrap: { marginTop: 16, paddingTop: 10, borderTopWidth: 1, borderTopColor: ink(0.08) },
  toggle: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 4, paddingHorizontal: 2 },
  toggleText: { color: colors.textSub, fontSize: 12 },
  hint: { marginTop: 2, marginHorizontal: 2, marginBottom: 8, color: colors.textSub, fontSize: 11 },
  list: { gap: 6, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: ink(0.05) },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  name: { width: 60, color: colors.text, fontSize: 12 },
  bar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: ink(0.08), overflow: "hidden" },
  fill: { height: "100%", borderRadius: 3 },
  value: { minWidth: 62, textAlign: "right", color: colors.text, fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  percent: { color: colors.textSub, fontWeight: "500" },
  sub: { marginTop: 12, marginHorizontal: 2, marginBottom: 6, color: colors.textSub, fontSize: 11, fontWeight: "700" },
  forms: { gap: 4 },
  form: { flexDirection: "row", alignItems: "center", gap: 8, padding: 4, paddingLeft: 8, borderRadius: 12, backgroundColor: ink(0.04) },
  formIndex: { width: 20, color: colors.textSub, fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  formName: { flex: 1, minWidth: 0, color: colors.text, fontSize: 12 },
  formMs: { color: colors.textSub, fontSize: 12, fontVariant: ["tabular-nums"] },
  select: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
    width: 112,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: ink(0.1),
    backgroundColor: colors.surface,
  },
  selectOn: { borderColor: colors.text },
  selectText: { flexShrink: 1, color: colors.textSub, fontSize: 12 },
  selectTextOn: { color: colors.text, fontWeight: "700" },
});
