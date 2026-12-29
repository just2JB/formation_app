import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { TeamMember } from "@/api/choreography";
import { useSpot } from "@/features/helper/spots";
import { useEvent } from "@/lib/hooks/useEvent";
import { colors, radius } from "@/lib/theme";
import { MAX_DANCERS } from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { ChoreoDoc } from "@/model/types";
import { LinkButton } from "../ui/LinkButton";
import { CenterStats } from "./CenterStats";
import { DancerRow } from "./DancerRow";
import { nameMatches } from "./nameSearch";
import { TeamMemberPicker } from "./TeamMemberPicker";
import { useTeamMembers } from "./useTeamMembers";

type Props = {
  doc: ChoreoDoc;
  selectedIds: string[];
  onSelectIds: (ids: string[]) => void;
  onRename: (id: string, name: string) => void;
  onColor: (ids: string[], color: string) => void;
  onRemove: (ids: string[]) => void;
  onAddDancer: () => void;
  /** 팀 대형이면 그 팀: 팀원을 골라 넣을 수 있다 */
  teamId: string | null;
  onAddMembers: (members: TeamMember[]) => void;
  onSetCenter: (formationIndex: number, dancerId: string | null) => void;
};

/** 인원: 이름 찾기 · 고르기 · 색과 이름 바꾸기 · 빼기 · 추가 · 센터 시간 (웹 DancerPanel.jsx) */
export function DancerPanel({
  doc,
  selectedIds,
  onSelectIds,
  onRename,
  onColor,
  onRemove,
  onAddDancer,
  teamId,
  onAddMembers,
  onSetCenter,
}: Props) {
  const { dancers, formations } = doc;
  const addRef = useSpot("add-dancer");
  const rowRef = useSpot("dancer-row");
  const [query, setQuery] = useState("");
  const [coloringId, setColoringId] = useState<string | null>(null);

  const linked = new Set(dancers.map((d) => d.memberId));
  const members = useTeamMembers(teamId).filter((m) => !linked.has(m._id));
  const room = MAX_DANCERS - dancers.length;
  const full = room <= 0;

  const searching = query.trim() !== "";
  const shown = dancers
    .map((dancer, index) => ({ dancer, number: index + 1 }))
    .filter(({ dancer }) => nameMatches(dancer.name, query));
  const shownIds = shown.map(({ dancer }) => dancer.id);
  const selected = new Set(selectedIds);
  const allPicked = shownIds.length > 0 && shownIds.every((id) => selected.has(id));

  // 한 사람만 바뀌었을 때 다른 줄을 다시 그리지 않게 늘 같은 함수로 넘긴다
  const select = useEvent((id: string) =>
    onSelectIds(selected.has(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]),
  );
  const toggleColoring = useEvent((id: string) => setColoringId((now) => (now === id ? null : id)));
  const color = useEvent((id: string, next: string) => {
    onColor([id], next);
    setColoringId(null);
  });
  const rename = useEvent(onRename);
  const remove = useEvent((id: string) => onRemove([id]));

  return (
    <View style={styles.panel}>
      {dancers.length + members.length > 1 ? (
        <View style={styles.find}>
          <Ionicons name="search" size={16} color={colors.textSub} />
          <TextInput
            style={styles.findInput}
            placeholder={t("이름 또는 초성")}
            placeholderTextColor={colors.textSub}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel={t("인원 이름 찾기")}
          />
          {query ? (
            <Pressable style={styles.clear} onPress={() => setQuery("")} accessibilityRole="button" accessibilityLabel={t("찾기 지우기")}>
              <Ionicons name="close" size={16} color={colors.textSub} />
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {dancers.length > 0 ? (
        <View style={styles.bar}>
          <Text style={styles.meta}>
            {searching ? t("{n}명 찾음", { n: shown.length }) : selectedIds.length > 0 ? t("{n}명 고름", { n: selectedIds.length }) : ""}
          </Text>
          {shownIds.length > 0 ? (
            <LinkButton
              label={allPicked ? t("선택 해제") : searching ? t("찾은 사람 모두 선택") : t("모두 선택")}
              onPress={() => onSelectIds(allPicked ? [] : shownIds)}
            />
          ) : null}
        </View>
      ) : (
        <Text style={styles.empty}>{t("아직 댄서가 없어요")}</Text>
      )}

      <View style={styles.list}>
        {shown.map(({ dancer, number }) => (
          <View key={dancer.id} ref={number === 1 ? rowRef : undefined} collapsable={false}>
            <DancerRow
              dancer={dancer}
              number={number}
              selected={selected.has(dancer.id)}
              coloring={coloringId === dancer.id}
              onSelect={select}
              onColoring={toggleColoring}
              onColor={color}
              onRename={rename}
              onRemove={remove}
            />
          </View>
        ))}
      </View>

      {members.length > 0 ? <TeamMemberPicker members={members} query={query} room={room} onAdd={onAddMembers} /> : null}
      <Pressable
        ref={addRef}
        style={({ pressed }) => [styles.add, pressed && styles.addPressed, full && styles.off]}
        disabled={full}
        onPress={onAddDancer}
        accessibilityRole="button"
      >
        <Ionicons name="person-add" size={15} color={colors.text} />
        <Text style={styles.addText}>{t("댄서 추가")}</Text>
      </Pressable>
      {full ? <Text style={styles.meta}>{t("최대 {n}명", { n: MAX_DANCERS })}</Text> : null}

      {dancers.length > 0 && formations.length > 0 ? <CenterStats doc={doc} onSetCenter={onSetCenter} /> : null}
    </View>
  );
}

const ink = (a: number) => `rgba(236,236,238,${a})`;

// 02-panels.css .fmPanel · 13-dancers-stage-settings.css .fmFind
const styles = StyleSheet.create({
  panel: { padding: 14, borderRadius: 16, backgroundColor: ink(0.04) },
  find: { flexDirection: "row", alignItems: "center", gap: 8, height: 40, paddingLeft: 12, borderRadius: radius.pill, backgroundColor: ink(0.07) },
  findInput: { flex: 1, minWidth: 0, height: 40, paddingVertical: 0, paddingRight: 12, color: colors.text, fontSize: 14 },
  clear: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, minHeight: 36, paddingHorizontal: 2 },
  meta: { color: colors.textSub, fontSize: 12, fontVariant: ["tabular-nums"] },
  empty: { paddingVertical: 12, color: colors.textSub, fontSize: 13 },
  list: { gap: 2 },
  add: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 44,
    marginTop: 12,
    marginBottom: 4,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.border,
  },
  addPressed: { backgroundColor: ink(0.06) },
  addText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  off: { opacity: 0.4 },
});
