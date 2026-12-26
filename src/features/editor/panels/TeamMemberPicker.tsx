import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { TeamMember } from "@/api/choreography";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import { nameMatches } from "./nameSearch";

type Props = {
  /** 아직 인원에 없는 팀원 */
  members: TeamMember[];
  /** 인원 이름 찾기에 쓴 말 */
  query: string;
  /** 더 넣을 수 있는 사람 수 */
  room: number;
  onAdd: (members: TeamMember[]) => void;
};

/** 팀 대형의 인원에 팀원 넣기 (웹 DancerPanel.jsx .fmPanel__add) */
export function TeamMemberPicker({ members, query, room, onAdd }: Props) {
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const shown = members.filter((m) => nameMatches(m.username, query));
  const chosen = members.filter((m) => picked.has(m._id));
  const allPicked = shown.length > 0 && shown.every((m) => picked.has(m._id));
  const full = room <= 0;

  const toggle = (id: string) =>
    setPicked((now) => {
      const next = new Set(now);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text style={styles.title}>{t("팀원 추가 · 눌러서 고르기")}</Text>
        {shown.length > 1 ? (
          <Pressable
            onPress={() => setPicked(new Set(allPicked ? [] : shown.map((m) => m._id)))}
            disabled={full}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.link}>{allPicked ? t("고른 것 해제") : t("모두 고르기")}</Text>
          </Pressable>
        ) : null}
      </View>
      {shown.length === 0 ? (
        <Text style={styles.hint}>{t("찾는 팀원 없음")}</Text>
      ) : (
        <View style={styles.chips}>
          {shown.map((m) => {
            const on = picked.has(m._id);
            return (
              <Pressable
                key={m._id}
                style={[styles.chip, on && styles.chipOn, full && styles.off]}
                onPress={() => toggle(m._id)}
                disabled={full}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                aria-pressed={on}
              >
                <Ionicons name={on ? "checkmark" : "add"} size={14} color={on ? colors.bg : colors.text} />
                <Text style={[styles.chipText, on && { color: colors.bg }]}>{m.username || t("이름 없음")}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      {chosen.length > 0 && !full ? (
        <Pressable
          style={styles.add}
          onPress={() => {
            onAdd(chosen.slice(0, room));
            setPicked(new Set());
          }}
          accessibilityRole="button"
        >
          <Text style={styles.addText}>{t("고른 {n}명 추가", { n: Math.min(chosen.length, room) })}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, marginTop: 14 },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { color: colors.textSub, fontSize: 13 },
  link: { color: colors.text, fontSize: 13, fontWeight: "600", textDecorationLine: "underline" },
  hint: { color: colors.textSub, fontSize: 13 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 34,
    paddingLeft: 9,
    paddingRight: 13,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.08)",
  },
  chipOn: { backgroundColor: colors.text },
  chipText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  off: { opacity: 0.4 },
  add: { height: 42, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: colors.text },
  addText: { color: colors.bg, fontSize: 14, fontWeight: "700" },
});
