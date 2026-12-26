import Ionicons from "@expo/vector-icons/Ionicons";
import { memo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import type { Dancer } from "@/model/types";
import { ColorSwatches } from "./ColorSwatches";
import { DancerNameInput } from "./DancerNameInput";

type Props = {
  dancer: Dancer;
  /** 무대에 적히는 번호 (1부터) */
  number: number;
  selected: boolean;
  /** 색 고르기를 펼쳤다 */
  coloring: boolean;
  onSelect: (id: string) => void;
  onColoring: (id: string) => void;
  onColor: (id: string, color: string) => void;
  onRename: (id: string, name: string) => void;
  onRemove: (id: string) => void;
};

/** 인원 한 줄: 번호를 누르면 고르고, 색 · 이름은 그 자리에서 고친다 (웹 .fmPanel__row) */
export const DancerRow = memo(function DancerRow({
  dancer,
  number,
  selected,
  coloring,
  onSelect,
  onColoring,
  onColor,
  onRename,
  onRemove,
}: Props) {
  const { id, name, color } = dancer;
  // 이름은 누를 때만 입력칸으로 바꾼다 (입력칸을 사람 수만큼 만들면 창이 늦게 열린다)
  const [naming, setNaming] = useState(false);
  return (
    <View style={[styles.row, selected && styles.rowOn]}>
      <View style={styles.main}>
        <Pressable
          style={[styles.number, selected && styles.numberOn]}
          onPress={() => onSelect(id)}
          hitSlop={SLOP}
          accessibilityRole="button"
          accessibilityLabel={t("{name} 선택", { name })}
          aria-pressed={selected}
        >
          <Text style={[styles.numberText, selected && { color: colors.bg }]}>{number}</Text>
        </Pressable>
        <Pressable
          style={[styles.dot, { backgroundColor: color }]}
          onPress={() => onColoring(id)}
          hitSlop={SLOP}
          accessibilityRole="button"
          accessibilityLabel={t("{name} 색 바꾸기", { name })}
          aria-expanded={coloring}
        >
          <View style={styles.dotInset} />
        </Pressable>
        {naming ? (
          <DancerNameInput dancer={dancer} onRename={onRename} autoFocus onDone={() => setNaming(false)} />
        ) : (
          <Pressable
            style={styles.name}
            onPress={() => setNaming(true)}
            accessibilityRole="button"
            accessibilityLabel={t("{name} 이름 바꾸기", { name })}
          >
            <Text style={styles.nameText} numberOfLines={1}>
              {name}
            </Text>
          </Pressable>
        )}
        {dancer.memberId ? <Text style={styles.badge}>{t("팀원")}</Text> : null}
        <Pressable
          style={styles.remove}
          onPress={() => onRemove(id)}
          accessibilityRole="button"
          accessibilityLabel={t("{name} 빼기", { name })}
        >
          {({ pressed }) => <Ionicons name="trash-outline" size={16} color={pressed ? colors.danger : colors.textMuted} />}
        </Pressable>
      </View>
      {coloring ? <ColorSwatches value={color} onPick={(next) => onColor(id, next)} style={styles.swatches} /> : null}
    </View>
  );
});

/** 번호와 색 점은 서로 붙어 있어 옆으로는 조금만 넓힌다 */
const SLOP = { top: 8, bottom: 8, left: 4, right: 4 };

const ink = (a: number) => `rgba(236,236,238,${a})`;

const styles = StyleSheet.create({
  row: { borderRadius: 10 },
  rowOn: { backgroundColor: ink(0.08) },
  main: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingLeft: 4 },
  number: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: ink(0.08) },
  numberOn: { backgroundColor: colors.text },
  numberText: { color: colors.text, fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  dot: { width: 22, height: 22, borderRadius: 11 },
  dotInset: { flex: 1, borderRadius: 11, borderWidth: 1, borderColor: "rgba(0,0,0,0.25)" },
  // 입력칸(DancerNameInput)으로 바뀌어도 글자가 제자리에 있게 같은 여백
  name: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: "center", paddingHorizontal: 7 },
  nameText: { color: colors.text, fontSize: 14 },
  badge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: "hidden",
    backgroundColor: ink(0.08),
    color: colors.textSub,
    fontSize: 11,
  },
  remove: { width: 40, height: 44, alignItems: "center", justifyContent: "center" },
  swatches: { paddingTop: 4, paddingRight: 8, paddingBottom: 10, paddingLeft: 40 },
});
